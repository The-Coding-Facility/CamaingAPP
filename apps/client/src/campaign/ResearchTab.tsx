import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { researchCost, viewResearchState, type Command, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized, type Localized } from "../state/localized.js";
import { fmt, partName } from "./economy-text.js";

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
      if (kind === "capital") return t("research.unlock.capital", { name: partName(mode, loc, "capital", "self", id) });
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
  return props.view.me ? <PlayerResearch {...props} /> : <HostResearch view={props.view} />;
}

function PlayerResearch({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const points = me.resources.research_points ?? 0;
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
        <span className="wf-kicker">{t("research.points")}</span>
        <strong className="wf-mono" style={{ fontSize: 22 }}>{fmt(points)}</strong>
        <span className="wf-muted" style={{ fontSize: 13 }}>{t("research.perRound", { n: fmt(me.economy.researchPerRound) })}</span>
        <span style={{ flexBasis: "100%", fontSize: 13, color: chosen ? "var(--wf-accent)" : "var(--wf-text-2)" }}>
          {chosenNode ? t("research.chosenBranch", { name: loc(chosenNode[1].name) }) : t("research.noBranch")}
        </span>
      </section>
      {Object.entries(mode.research).map(([tierId, tier], i) => {
        const level = levels[tier.requires];
        const branch = level?.branch;
        const branchState = branch && chosen ? (branch === chosen ? "yours" : "other") : null;
        return (
          <section key={tierId} className="wf-tier" data-branch={branchState ?? undefined} aria-label={loc(tier.name)}>
            <header className="wf-tier-head">
              <span className="wf-tier-num">{t("research.tier", { n: ROMAN[i] ?? i + 1 })}</span>
              <h3 className="wf-tier-title">{loc(tier.name)}</h3>
              <span className="wf-muted" style={{ fontSize: 12 }}>
                {t("research.requires", { name: loc(level?.name) || tier.requires })}
                {branchState === "yours" && ` · ${t("research.yourBranch")}`}
                {branchState === "other" && ` · ${t("research.otherBranch")}`}
              </span>
            </header>
            {Object.entries(tier.groups).map(([gid, g]) => (
              <div key={gid} className="wf-tier-group">
                <h4 className="wf-kicker" style={{ margin: "4px 0", fontSize: 10 }}>
                  {loc(g.name)}
                  {g.exclusive && <span style={{ color: "var(--wf-warn)", marginLeft: 8 }}>{t("research.chooseOne")}</span>}
                </h4>
                <ul className="wf-nodes">
                  {Object.entries(g.nodes).map(([nid, node]) => {
                    const st = viewResearchState(view, mode, nid);
                    const cost = researchCost(mode, nid);
                    const name = loc(node.name);
                    const unlocks = unlockText(mode, loc, t, node.unlocks);
                    return (
                      <li key={nid} className="wf-node" data-state={st === "available" ? (points >= cost ? "available" : "waiting") : st === "done" || st === "pending" ? st : "locked"} aria-label={name}>
                        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                          <strong style={{ flex: 1 }}>{name}</strong>
                          <span className="wf-mono" style={{ fontSize: 12 }}>{t("research.cost", { n: cost })}</span>
                        </div>
                        {unlocks && <span className="wf-muted" style={{ fontSize: 12 }}>{t("research.unlocks", { list: unlocks })}</span>}
                        {st === "done" && <span style={{ fontSize: 12, color: "var(--wf-good)" }}>✓ {t("research.done")}</span>}
                        {st === "pending" && <span style={{ fontSize: 12, color: "var(--wf-info)" }}>{t("research.pending")}</span>}
                        {st === "TIER_LOCKED" && <span style={{ fontSize: 12, color: "var(--wf-text-3)" }}>{t("research.locked_TIER_LOCKED", { level: loc(level?.name) || tier.requires })}</span>}
                        {st === "EXCLUSIVE_CHOSEN" && <span style={{ fontSize: 12, color: "var(--wf-text-3)" }}>{t("research.locked_EXCLUSIVE_CHOSEN")}</span>}
                        {st === "available" && canAct && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <Button
                              variant={points >= cost ? "primary" : "default"}
                              style={{ minHeight: 34, fontSize: 12 }}
                              disabled={busy || points < cost}
                              title={points < cost ? t("research.notEnough") : undefined}
                              aria-label={`${t("research.start")} ${name}`}
                              onClick={() => onCommand({ type: "research", nodeId: nid })}
                            >
                              {t("research.start")}
                            </Button>
                            {points < cost && <span className="wf-muted wf-mono" style={{ fontSize: 11 }}>{fmt(points)}/{cost}</span>}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function HostResearch({ view }: { view: PlayerView }) {
  const { t } = useTranslation();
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
            <th scope="col">{t("research.points")}</th>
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
              <td className="wf-mono">{p.resources ? fmt(p.resources.research_points ?? 0) : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
