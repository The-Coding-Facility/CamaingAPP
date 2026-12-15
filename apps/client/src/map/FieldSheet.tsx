import { useTranslation } from "react-i18next";
import { viewBuildBlocker, viewSlots, type Command, type FieldView, type ForceView, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { forceName } from "../campaign/military-text.js";
import { OperationsPanel, ShipyardPanel, WagonBox } from "../campaign/OperationsPanel.js";
import { useLocalized } from "../state/localized.js";
import { nextStepCost, pathEnd } from "./moves.js";
import { BuildingCards } from "./BuildingCards.js";
import { fieldLabel as fieldName, modeHasRoads } from "./field-label.js";

interface Props {
  field: FieldView;
  view: PlayerView;
  mode: ModeData;
  activeForce: ForceView | null;
  canAct: boolean;
  busy: boolean;
  error: string | null;
  onCommand(cmd: Command): void;
  /** Opens the build panel for one of the viewer's own fields. */
  onBuild?(fieldId: string): void;
  /** Opens the recruit form for a site on this field. */
  onRecruitAt?(site: { fieldId: string; siteId: string }): void;
}

/** Details of the tapped field and the orders that are possible there. */
export function FieldSheet({ field, view, mode, activeForce, canAct, busy, error, onCommand, onBuild, onRecruitAt }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me;
  const terrain = field.terrain === "unknown" ? null : mode.terrain[field.terrain];
  const owner = field.ownerId === "unknown" ? t("campaign.unknownOwner") : field.ownerId === null ? t("campaign.neutral") : field.ownerId === me?.id ? t("campaign.yours") : view.players.find((p) => p.id === field.ownerId)?.name ?? "?";
  const ownerColor = field.ownerId && field.ownerId !== "unknown" ? view.players.find((p) => p.id === field.ownerId)?.color : undefined;
  const forcesHere = view.forces.filter((f) => f.fieldId === field.id);
  const cost = canAct && activeForce ? nextStepCost(view, mode, activeForce, field.id) : null;
  const atEnd = activeForce ? pathEnd(activeForce) === field.id : false;
  const claim = mode.rules.claim;
  const claimAt = mode.rules.control.claimAt;
  const canClaimHere = canAct && field.visibility === "visible" && field.ownerId === null && !!terrain?.claimable;
  const control = field.control ?? 0;
  const capital = field.buildings?.some((b) => b.typeId === "capital");
  const settlement = field.buildings?.some((b) => b.typeId === "settlement");
  const site = me?.recruitSites.find((x) => x.fieldId === field.id && !x.busy) ?? null;
  const ownWagon = me ? forcesHere.find((f) => f.ownerId === me.id && f.kind === "wagon") : undefined;
  const hostile = (field.ownerId !== null && field.ownerId !== "unknown" && field.ownerId !== me?.id) || field.camp === true || forcesHereHostile(view, field.id, me?.id);

  return (
    <section className="wf-panel wf-enter" aria-label={fieldName(t, loc, mode, field)} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
      <header style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 17 }}>{fieldName(t, loc, mode, field)}</strong>
        <span style={{ fontStyle: "italic", color: ownerColor ?? "var(--wf-accent)" }}>{owner}</span>
        <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 14 }}>
          {terrain ? loc(terrain.name) : t("campaign.unknownTerrain")} · {t(`campaign.stage_${field.stage}`)}
        </span>
      </header>
      {view.diplomacy.embassies.some((e) => e.fieldId === field.id) && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {view.diplomacy.embassies
            .filter((e) => e.fieldId === field.id)
            .map((e) => (
              <span key={e.id} className="wf-tag">
                {t("realm.embassy.of", { name: view.players.find((p) => p.id === e.ownerId)?.name ?? "?" })}
              </span>
            ))}
        </div>
      )}
      {(field.infected || field.blocked) && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {field.infected && <span className="wf-tag wf-tag-plague">{t("realm.infected")}</span>}
          {field.blocked && <span className="wf-tag">{t("realm.blocked")}</span>}
        </div>
      )}
      {field.control !== null && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <span className="wf-muted">{t("campaign.control")}</span>
          <span style={{ flex: 1, height: 5, background: "var(--wf-line-soft)" }}>
            <span style={{ display: "block", height: "100%", width: `${Math.min(100, Math.abs(control))}%`, background: control >= 0 ? "var(--wf-good)" : "var(--wf-accent)", transition: "width .4s" }} />
          </span>
          <span className="wf-mono">{Math.abs(control)}%</span>
        </div>
      )}
      {canClaimHere && <ControlNote control={control} gain={field.controlGain ?? 0} claimAt={claimAt} forceHere={forcesHere.some((f) => f.ownerId === me?.id)} perRound={mode.rules.control.perRound} />}
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
        {[!modeHasRoads(mode) || field.road === null ? "" : field.road ? t("campaign.road") : t("campaign.noRoad"), capital ? t("campaign.capital") : settlement ? t("campaign.settlement") : ""].filter(Boolean).join(" · ")}
      </p>
      {forcesHere.map((f) => (
        <p key={f.id} style={{ margin: 0, fontSize: 14 }}>
          <span aria-hidden="true" style={{ color: view.players.find((p) => p.id === f.ownerId)?.color }}>
            ●{" "}
          </span>
          {forceName(mode, loc, f, t("campaign.army"))}
          {f.kind === "convoy" && f.ships != null && ` · ${t("ships.onBoard", { count: f.ships, cargo: f.cargo ?? 0 })}`}
          {f.kind !== "wagon" && f.kind !== "convoy" && f.units !== null && ` · ${t("campaign.units", { count: f.units })}`}
          {f.kind !== "wagon" && f.kind !== "convoy" && f.characters !== null && ` · ${t("campaign.characters", { count: f.characters })}`}
          {f.points !== null && ` · ${t("army.points", { n: f.points })}`}
          {f.plannedPath && f.plannedPath.length > 0 && ` · ${t("campaign.planned", { n: f.plannedPath.length })}`}
        </p>
      ))}
      <BuildingCards key={field.id} field={field} view={view} mode={mode} />
      {ownWagon && <WagonBox field={field} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} wagon={ownWagon} />}
      <OperationsPanel field={field} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
      <ShipyardPanel key={`ships-${field.id}`} field={field} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
      {canAct && terrain && !terrain.passable && <p className="wf-muted" style={{ margin: 0 }}>{t("campaign.notPassable")}</p>}
      {canAct && activeForce && terrain?.passable && cost === null && !atEnd && <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("campaign.notAdjacent")}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {cost !== null && activeForce && (
          <Button variant="primary" disabled={busy || (me?.ap ?? 0) < cost} onClick={() => onCommand({ type: "planMove", forceId: activeForce.id, to: field.id })}>
            {hostile ? t("campaign.attackHere", { ap: cost }) : t("campaign.moveHere", { ap: cost })}
          </Button>
        )}
        {canAct && onBuild && field.ownerId === me?.id && roomHere(view, mode, field) && (
          <Button disabled={busy} onClick={() => onBuild(field.id)}>
            {t("economy.buildHere")}
          </Button>
        )}
        {canAct && onRecruitAt && site && (
          <Button disabled={busy} onClick={() => onRecruitAt({ fieldId: site.fieldId, siteId: site.siteId })}>
            {t("army.recruitHere")}
          </Button>
        )}
        {canClaimHere && (
          <Button disabled={busy || control < claimAt} onClick={() => onCommand({ type: "claimField", fieldId: field.id })}>
            {claim.prestige > 0 ? t("campaign.claim", { prestige: claim.prestige, ap: claim.ap }) : t("campaign.claimAp", { ap: claim.ap })}
          </Button>
        )}
        {canAct && activeForce && atEnd && (activeForce.plannedPath?.length ?? 0) > 0 && (
          <Button variant="ghost" disabled={busy} onClick={() => onCommand({ type: "cancelMove", forceId: activeForce.id })}>
            {t("campaign.cancelMove")}
          </Button>
        )}
      </div>
      <ErrorBanner message={error} />
    </section>
  );
}

/** True when another player's force stands on the field. */
function forcesHereHostile(view: PlayerView, fieldId: string, me: string | undefined): boolean {
  return view.forces.some((f) => f.fieldId === fieldId && f.ownerId !== me);
}

/**
 * How the viewer's control on an unclaimed field grows (0.8.0): the share, the gain per round with its reasons,
 * the rounds until it can be claimed, or how to start gaining control.
 */
function ControlNote({ control, gain, claimAt, forceHere, perRound }: { control: number; gain: number; claimAt: number; forceHere: boolean; perRound: number }) {
  const { t } = useTranslation();
  const border = gain - (forceHere ? perRound : 0) > 0;
  const why = border && forceHere ? "borderAndForce" : border ? "border" : "force";
  const missing = Math.max(0, claimAt - control);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 13 }}>
      <span>{t("campaign.controlYou", { n: control })}</span>
      {gain > 0 ? (
        <>
          <span className="wf-muted">{t(`campaign.controlGain_${why}`, { n: gain })}</span>
          {missing > 0 && <span className="wf-muted">{t("campaign.claimableIn", { count: Math.ceil(missing / gain) })}</span>}
        </>
      ) : (
        missing > 0 && <span className="wf-muted">{t("campaign.controlHow")}</span>
      )}
      {missing > 0 && <span style={{ color: "var(--wf-warn)" }}>{t("campaign.claimNeeds", { n: claimAt })}</span>}
    </div>
  );
}

/**
 * 0.11.0: can anything still go on this field of yours — a free slot, a building that needs no slot, or an
 * extension? In Burning Worlds a territory with its one building is full, so it offers no "Build here".
 */
function roomHere(view: PlayerView, mode: ModeData, field: FieldView): boolean {
  const slots = viewSlots(view, mode, field.id);
  if (slots.used < slots.total) return true;
  if (Object.entries(mode.buildings).some(([id, def]) => !def.slot && viewBuildBlocker(view, mode, field.id, id) !== "UNKNOWN_BUILDING")) return true;
  return (field.buildings ?? []).some((b) => Object.keys(mode.buildings[b.typeId]?.extensions ?? {}).length > 0);
}
