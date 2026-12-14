import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { areAdjacent, type Command, type EdictOption, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { fieldLabel } from "../map/field-label.js";
import { viewTopology } from "../map/moves.js";
import { useLocalized, type Localized } from "../state/localized.js";
import { blockerText, costText } from "./realm-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
}

/** Edicts (spec §9.16): interventions with the realm's rituals, and lasting decrees. */
export function EdictsTab(props: Props) {
  const { t } = useTranslation();
  const [part, setPart] = useState<"interventions" | "decrees">("interventions");
  if (!props.view.me)
    return (
      <section className="wf-panel">
        <p style={{ margin: 0 }}>{t("realm.edicts.hostNote")}</p>
      </section>
    );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 8 }}>
        {(["interventions", "decrees"] as const).map((p) => (
          <button key={p} type="button" className={`wf-btn${part === p ? " wf-btn-primary" : ""}`} aria-pressed={part === p} onClick={() => setPart(p)}>
            {t(`realm.edicts.${p}`)}
          </button>
        ))}
      </div>
      {part === "interventions" ? <Interventions {...props} /> : <Decrees {...props} />}
    </div>
  );
}

function Interventions({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const me = view.me!;
  return (
    <section aria-label={t("realm.edicts.interventions")}>
      {me.edictOptions.length === 0 && <p className="wf-muted">{t("realm.edicts.none")}</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {me.edictOptions.map((o) => (
          <EdictCard key={o.id} option={o} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
        ))}
      </ul>
    </section>
  );
}

function EdictCard({ option, view, mode, canAct, busy, onCommand }: Props & { option: EdictOption }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const def = option.kind === "ritual" ? mode.edicts.rituals[option.id]! : mode.edicts.interventions[option.id]!;
  const name = loc(def.name);
  const target = def.effect.target ?? "none";
  const choices = targetChoices(view, mode, target, t, loc);
  const [choice, setChoice] = useState("");
  const picked = choices.some((c) => c.id === choice) ? choice : "";
  const needsTarget = target !== "none";
  const state = option.readyRound ? t("realm.edicts.readyIn", { round: option.readyRound }) : option.blocker ? blockerText(mode, loc, t, view, option.blocker) : null;
  const issue = () => {
    const cmd: Command = { type: "issueEdict", edictId: option.id };
    if (target === "realm") cmd.targetPlayerId = picked;
    else if (target === "lostSoldier") cmd.soldierId = picked;
    else if (needsTarget) cmd.fieldId = picked;
    onCommand(cmd);
  };
  return (
    <li className="wf-panel" aria-label={name} style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <strong>{name}</strong>
        {option.kind === "ritual" && <span className="wf-kicker">{t("realm.edicts.ritual")}</span>}
        <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 14 }}>
          {costText(mode, loc, t, view, option.cost)}
          {def.cooldown > 0 && ` · ${t("realm.edicts.cooldown", { n: def.cooldown })}`}
        </span>
      </div>
      <span style={{ fontSize: 15 }}>{loc(def.text)}</span>
      {needsTarget && (
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="wf-muted">{t("realm.edicts.target")}</span>
          <select className="wf-input" value={picked} onChange={(e) => setChoice(e.target.value)} aria-label={t("realm.edicts.targetFor", { name })}>
            <option value="">{choices.length === 0 ? t("realm.edicts.noTarget") : t("realm.edicts.pick")}</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {state && <span className="wf-muted" style={{ fontSize: 14 }}>{state}</span>}
        <Button variant="primary" style={{ marginLeft: "auto" }} disabled={!canAct || busy || !!option.blocker || (needsTarget && !picked)} aria-label={t("realm.edicts.issueNamed", { name })} onClick={issue}>
          {t("realm.edicts.issue")}
        </Button>
      </div>
    </li>
  );
}

function targetChoices(view: PlayerView, mode: ModeData, target: string, t: TFunction, loc: (x: Localized | undefined | null) => string): { id: string; label: string }[] {
  const me = view.me!;
  const own = view.fields.filter((f) => f.ownerId === me.id);
  const label = (f: { id: string; q: number; r: number }) => fieldLabel(t, loc, mode, f);
  const topo = viewTopology(view, mode);
  if (target === "ownField") return own.map((f) => ({ id: f.id, label: label(f) }));
  if (target === "infectedOwnField") return own.filter((f) => f.infected).map((f) => ({ id: f.id, label: label(f) }));
  if (target === "neighborField")
    return view.fields
      .filter((f) => f.visibility === "visible" && f.ownerId !== me.id && mode.terrain[f.terrain]?.passable && own.some((o) => areAdjacent(topo, o.id, f.id)))
      .map((f) => ({ id: f.id, label: label(f) }));
  if (target === "realm") return view.players.filter((p) => p.id !== me.id && !p.eliminated).map((p) => ({ id: p.id, label: p.name }));
  if (target === "lostSoldier") return [...me.fallen].reverse().map((s) => ({ id: s.id, label: s.name }));
  return [];
}

function Decrees({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const active = new Set(me.edicts.decrees);
  return (
    <section aria-label={t("realm.edicts.decrees")}>
      <p className="wf-muted" style={{ marginTop: 0 }}>{t("realm.edicts.decreeHint")}</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {Object.entries(mode.edicts.decrees).map(([id, d]) => {
          const on = active.has(id);
          const pending = me.edicts.pending.find((x) => x.decreeId === id);
          const name = loc(d.name);
          const upkeep = costText(mode, loc, t, view, d.upkeep);
          const cost = d.cost ? costText(mode, loc, t, view, d.cost) : "";
          // What the realm is short of to proclaim it (one-time cost).
          const short = !on && !pending ? Object.entries(d.cost ?? {}).find(([res, v]) => (res === "ap" ? me.ap : (me.resources[res] ?? 0)) < v) : undefined;
          const delayText = [
            d.delay?.on ? t("realm.edicts.delay_on", { count: d.delay.on }) : "",
            d.delay?.off ? t("realm.edicts.delay_off", { count: d.delay.off }) : "",
          ]
            .filter(Boolean)
            .join(" ");
          // Button: proclaim, revoke, cancel a waiting proclamation; a waiting revoke cannot be undone.
          const action = pending?.on ? "cancel" : on ? "revoke" : "proclaim";
          return (
            <li key={id} className="wf-panel" aria-label={name} style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <strong>{name}</strong>
                {on && <span className="wf-kicker">{t("realm.edicts.active")}</span>}
                {pending && <span className="wf-kicker">{t("realm.edicts.pending")}</span>}
                {upkeep && <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 14 }}>{t("realm.edicts.upkeep", { cost: upkeep })}</span>}
              </div>
              <span style={{ fontSize: 15 }}>{loc(d.text)}</span>
              {(cost || delayText) && (
                <span className="wf-muted" style={{ fontSize: 14, display: "flex", flexDirection: "column" }}>
                  {cost && <span>{t("realm.edicts.oneTime", { cost })}</span>}
                  {delayText && <span>{delayText}</span>}
                </span>
              )}
              {pending && <span style={{ fontSize: 14, color: "var(--wf-warn)" }}>{t(pending.on ? "realm.edicts.startsIn" : "realm.edicts.endsIn", { round: pending.round })}</span>}
              {short && <span style={{ fontSize: 14, color: "var(--wf-warn)" }}>{blockerText(mode, loc, t, view, `NOT_ENOUGH_${short[0].toUpperCase()}`)}</span>}
              <Button
                variant={action === "proclaim" ? "primary" : undefined}
                style={{ alignSelf: "flex-end" }}
                disabled={!canAct || busy || (pending && !pending.on) || !!short}
                aria-pressed={on}
                aria-label={t(`realm.edicts.${action}Named`, { name })}
                onClick={() => onCommand({ type: "setDecree", decreeId: id, on: action === "proclaim" })}
              >
                {t(`realm.edicts.${action}`)}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
