import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { researchCost, researchPrice, viewResearchState, type Command, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { useLocalized, type Localized } from "../state/localized.js";
import { fmt, partName, resourceName } from "./economy-text.js";
import { costName } from "./realm-text.js";
import { modeHas, researchCurrency } from "./mode-pages.js";
import { KindIcon, nodeKind, ResearchInfo } from "./research-info.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
}

type Loc = (txt: Localized | undefined | null) => string;

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Readable list of what a node unlocks. */
function unlockText(mode: ModeData, loc: Loc, t: TFunction, unlocks: string[]): string {
  const named = (table: unknown, id: string) => loc((table as Record<string, { name?: Localized }> | undefined)?.[id]?.name) || id.replace(/_/g, " ");
  return unlocks
    .map((u) => {
      const [kind, id = ""] = u.split(":");
      if (kind === "building") return partName(mode, loc, id);
      if (kind === "extension") {
        for (const [typeId, b] of Object.entries(mode.buildings)) if (b.extensions[id]) return partName(mode, loc, typeId, id);
        return id;
      }
      // 0.11.0: the mode's word for its capital ("Hideout: Fortified hideout" in Burning Worlds).
      if (kind === "capital") {
        const word = loc(mode.labels.capital);
        const name = partName(mode, loc, "capital", "self", id);
        return word ? t("research.unlock.levelOf", { word, name }) : t("research.unlock.capital", { name });
      }
      if (kind === "road") return t("research.unlock.road");
      if (kind === "ability") return t("research.unlock.ability", { name: named(mode.abilities, id) });
      if (kind === "treaty") return t("research.unlock.treaty", { name: id.replace(/_/g, " ") });
      if (kind === "faction") return t("research.unlock.faction", { name: id.replace(/_/g, " ") });
      return null;
    })
    .filter(Boolean)
    .join(" · ");
}

/** Research (spec §8, §9.11): tiers as chapters (Fantasy) or tech panels (Sci-Fi); the host sees everyone's progress. */
export function ResearchTab(props: Props) {
  return props.view.me ? <PlayerResearch {...props} /> : <HostResearch view={props.view} mode={props.mode} />;
}

function PlayerResearch({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const { points, costText, short } = useResearchMoney(mode, me.resources);
  // Entries whose info ("i") is open (0.8.0).
  const [info, setInfo] = useState<Set<string>>(new Set());
  const levels = mode.buildings.capital?.levels ?? {};
  const chosen = [...me.research.done, ...me.research.pending]
    .flatMap((n) => Object.values(mode.research).flatMap((tier) => Object.values(tier.groups).flatMap((g) => (g.nodes[n] ? g.nodes[n]!.unlocks : []))))
    .find((u) => u.startsWith("branch:"))
    ?.slice("branch:".length);
  const chosenNode = Object.values(mode.research)
    .flatMap((tier) => Object.values(tier.groups).flatMap((g) => Object.entries(g.nodes)))
    .find(([id, n]) => n.unlocks.includes(`branch:${chosen}`) && (me.research.done.includes(id) || me.research.pending.includes(id)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="wf-panel" style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span className="wf-kicker">{moneyLabel(mode, loc, t)}</span>
        <strong className="wf-mono" style={{ fontSize: 22 }}>{fmt(points)}</strong>
        {modeHas(mode, "research_points") && <span className="wf-muted" style={{ fontSize: 13 }}>{t("research.perRound", { n: fmt(me.economy.researchPerRound) })}</span>}
        {hasPaths(mode) && (
          <span style={{ flexBasis: "100%", fontSize: 13, color: chosen ? "var(--wf-accent)" : "var(--wf-text-2)" }}>
            {chosenNode ? t("research.chosenBranch", { name: loc(chosenNode[1].name) }) : t("research.noBranch")}
          </span>
        )}
      </section>
      <PathChooser view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
      {Object.entries(mode.research).map(([tierId, tier], i) => {
        const level = levels[tier.requires];
        const branch = level?.branch;
        const branchState = branch && chosen ? (branch === chosen ? "yours" : "other") : null;
        if (branchState === "other") {
          // A path the realm did not choose: only its heading, marked.
          return (
            <section key={tierId} className="wf-tier" data-branch="other" aria-label={loc(tier.name)}>
              <header className="wf-tier-head">
                <span className="wf-tier-num">{t("research.tier", { n: ROMAN[i] ?? i + 1 })}</span>
                <h3 className="wf-tier-title">{loc(tier.name)}</h3>
                <span className="wf-muted" style={{ fontSize: 12 }}>{t("research.notChosen")}</span>
              </header>
            </section>
          );
        }
        return (
          <section key={tierId} className="wf-tier" data-branch={branchState ?? undefined} aria-label={loc(tier.name)}>
            <header className="wf-tier-head">
              <span className="wf-tier-num">{t("research.tier", { n: ROMAN[i] ?? i + 1 })}</span>
              <h3 className="wf-tier-title">{loc(tier.name)}</h3>
              <span className="wf-muted" style={{ fontSize: 12 }}>
                {t("research.requires", { name: loc(level?.name) || tier.requires })}
                {branchState === "yours" && ` · ${t("research.yourBranch")}`}
              </span>
            </header>
            {/* 0.12.0: a created faction's own group is shown to that faction only. */}
            {Object.entries(tier.groups).filter(([, g]) => !g.factions || g.factions.includes(me.factionId)).map(([gid, g]) =>
              isPathGroup(g) ? (
                <p key={gid} className="wf-muted" style={{ margin: "4px 0", fontSize: 13 }}>
                  {loc(g.name)} · {t("research.pathAbove")}
                </p>
              ) : (
              <div key={gid} className="wf-tier-group">
                <h4 className="wf-kicker" style={{ margin: "4px 0", fontSize: 10 }}>
                  {loc(g.name)}
                  {g.exclusive && <span style={{ color: "var(--wf-warn)", marginLeft: 8 }}>{t("research.chooseOne")}</span>}
                </h4>
                <ul className="wf-nodes">
                  {Object.entries(g.nodes).map(([nid, node]) => {
                    const st = viewResearchState(view, mode, nid);
                    // 0.13.0: an entry can be paid with another resource (a faction type's special resource).
                    const price = researchPrice(mode, nid);
                    const cost = price.amount;
                    const own = price.resource !== researchCurrency(mode);
                    const ownName = own ? costName(mode, loc, t, view, price.resource) : "";
                    const have = own ? (me.resources[price.resource] ?? 0) : points;
                    const priceText = own ? t("research.costIn", { n: cost, res: ownName }) : costText(cost);
                    const shortText = own ? t("research.notEnoughOf", { res: ownName }) : short;
                    const name = loc(node.name);
                    const unlocks = unlockText(mode, loc, t, node.unlocks);
                    return (
                      <li key={nid} className="wf-node" data-state={st === "available" ? (have >= cost ? "available" : "waiting") : st === "done" || st === "pending" ? st : "locked"} aria-label={name}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <KindIcon kind={nodeKind(node)} />
                          <strong style={{ flex: 1 }}>{name}</strong>
                          <span className="wf-mono" style={{ fontSize: 12 }}>{priceText}</span>
                          <button
                            type="button"
                            className="wf-info-toggle"
                            aria-label={t("research.about", { name })}
                            aria-expanded={info.has(nid)}
                            aria-controls={`info-${nid}`}
                            onClick={() => setInfo((s) => (s.has(nid) ? new Set([...s].filter((x) => x !== nid)) : new Set([...s, nid])))}
                          >
                            i
                          </button>
                        </div>
                        {info.has(nid) && <ResearchInfo id={`info-${nid}`} mode={mode} node={node} label={t("research.about", { name })} />}
                        {unlocks && <span className="wf-muted" style={{ fontSize: 12 }}>{t("research.unlocks", { list: unlocks })}</span>}
                        {st === "done" && <span style={{ fontSize: 12, color: "var(--wf-good)" }}>✓ {t("research.done")}</span>}
                        {st === "pending" && <span style={{ fontSize: 12, color: "var(--wf-info)" }}>{t("research.pending")}</span>}
                        {st === "TIER_LOCKED" && <span style={{ fontSize: 12, color: "var(--wf-text-3)" }}>{t("research.locked_TIER_LOCKED", { level: loc(level?.name) || tier.requires })}</span>}
                        {st === "EXCLUSIVE_CHOSEN" && <span style={{ fontSize: 12, color: "var(--wf-text-3)" }}>{t("research.locked_EXCLUSIVE_CHOSEN")}</span>}
                        {st === "available" && canAct && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Button
                              variant={have >= cost ? "primary" : "default"}
                              style={{ minHeight: 34, fontSize: 12 }}
                              disabled={busy || have < cost}
                              title={have < cost ? shortText : undefined}
                              aria-label={`${t("research.start")} ${name}`}
                              onClick={() => onCommand({ type: "research", nodeId: nid })}
                            >
                              {t("research.start")}
                            </Button>
                            {have < cost && <span className="wf-muted wf-mono" style={{ fontSize: 11 }}>{fmt(have)}/{cost}</span>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              ),
            )}
          </section>
        );
      })}
    </div>
  );
}

type Group = ModeData["research"][string]["groups"][string];
/** The applied sciences: an exclusive group whose nodes open a branch (Art of War, Economic Miracle, Union Power). */
const isPathGroup = (g: Group) => g.exclusive && Object.values(g.nodes).some((n) => n.unlocks.some((u) => u.startsWith("branch:")));
/** Does the tree end in a choice of paths (Crowns and Blades)? */
const hasPaths = (mode: ModeData) => Object.values(mode.research).some((tier) => Object.values(tier.groups).some(isPathGroup));

/** What research is paid with: research points, or another resource such as Credits (0.11.0). */
const moneyLabel = (mode: ModeData, loc: ReturnType<typeof useLocalized>, t: TFunction) => (researchCurrency(mode) === "research_points" ? t("research.points") : resourceName(mode, loc, researchCurrency(mode)));

/** The research money of a realm, how a cost reads and what "not enough" says (0.11.0). */
function useResearchMoney(mode: ModeData, resources: Record<string, number>) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const currency = researchCurrency(mode);
  const points = resources[currency] ?? 0;
  if (currency === "research_points") return { points, costText: (n: number) => t("research.cost", { n }), short: t("research.notEnough") };
  const res = resourceName(mode, loc, currency);
  return { points, costText: (n: number) => t("research.costIn", { n, res }), short: t("research.notEnoughOf", { res }) };
}

/** "Choose your path": the three branches as one final decision (owner, 0.6.0). Foundations stay open to all. */
function PathChooser({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [asking, setAsking] = useState<{ id: string; name: string } | null>(null);
  const me = view.me!;
  const { points, costText } = useResearchMoney(mode, me.resources);
  const levels = mode.buildings.capital?.levels ?? {};
  const found = Object.values(mode.research).flatMap((tier) => Object.values(tier.groups).filter(isPathGroup).map((g) => ({ tier, g })))[0];
  if (!found) return null;
  const { tier, g } = found;
  return (
    <section className="wf-panel wf-path" aria-label={t("research.pathTitle")} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("research.pathTitle")}</h3>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("research.pathHint")}</p>
      {Object.keys(g.nodes).every((nid) => viewResearchState(view, mode, nid) === "TIER_LOCKED") && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--wf-warn)" }}>{t("research.locked_TIER_LOCKED", { level: loc(levels[tier.requires]?.name) || tier.requires })}</p>
      )}
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
        {Object.entries(g.nodes).map(([nid, node]) => {
          const st = viewResearchState(view, mode, nid);
          const name = loc(node.name);
          const cost = researchCost(mode, nid);
          const branch = node.unlocks.find((u) => u.startsWith("capital:"))?.slice("capital:".length);
          const yours = st === "done" || st === "pending";
          return (
            <article key={nid} aria-label={name} className="wf-path-card" data-state={yours ? "yours" : st === "EXCLUSIVE_CHOSEN" ? "other" : "open"} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <strong style={{ fontSize: 17 }}>{name}</strong>
              {branch && <span className="wf-muted" style={{ fontSize: 12 }}>{t("research.pathLeadsTo", { name: loc(levels[branch]?.name) || branch })}</span>}
              <span className="wf-mono" style={{ fontSize: 12 }}>{costText(cost)}</span>
              {yours && <span style={{ color: "var(--wf-good)", fontWeight: 600 }}>{st === "pending" ? t("research.yourPathSoon") : t("research.yourPath")}</span>}
              {st === "EXCLUSIVE_CHOSEN" && <span className="wf-muted">{t("research.notChosen")}</span>}
              {st === "available" && canAct && (
                <Button variant="primary" disabled={busy || points < cost} onClick={() => setAsking({ id: nid, name })} aria-label={t("research.choosePath", { name })}>
                  {t("research.choosePath", { name })}
                </Button>
              )}
            </article>
          );
        })}
      </div>
      <ConfirmDialog
        open={!!asking}
        title={t("research.pathTitle")}
        text={asking ? t("research.pathConfirm", { name: asking.name }) : ""}
        confirmLabel={t("research.choose")}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) onCommand({ type: "research", nodeId: asking.id });
          setAsking(null);
        }}
      />
    </section>
  );
}

function HostResearch({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const currency = researchCurrency(mode);
  return (
    <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>
        {t("research.everyone")}
      </h3>
      <table className="wf-table" aria-label={t("research.everyone")}>
        <thead>
          <tr>
            <th scope="col">{t("campaign.players")}</th>
            <th scope="col">{t("economy.researchDone")}</th>
            <th scope="col">{moneyLabel(mode, loc, t)}</th>
          </tr>
        </thead>
        <tbody>
          {view.players.map((p) => (
            <tr key={p.id} aria-label={p.name}>
              <td>
                <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: p.color, marginRight: 6 }} />
                {p.name}
              </td>
              <td className="wf-mono">{p.researchDone ?? "–"}</td>
              <td className="wf-mono">{p.resources ? fmt(p.resources[currency] ?? 0) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
