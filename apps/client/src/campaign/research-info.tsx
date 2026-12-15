import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { ModeData } from "@warforge/modes";
import { useLocalized, type Localized } from "../state/localized.js";
import { amountsText, effectLines, partName, resourceName } from "./economy-text.js";

export type UnlockKind = "building" | "extension" | "capital" | "treaty" | "ability" | "branch" | "faction" | "road" | "other";
type Loc = (txt: Localized | undefined | null) => string;
type Node = ModeData["research"][string]["groups"][string]["nodes"][string];

const KINDS: UnlockKind[] = ["building", "extension", "capital", "treaty", "ability", "branch", "faction", "road"];

/** The kind of one unlock ("building:farm" → "building"). */
export function unlockKind(unlock: string): UnlockKind {
  const kind = unlock.split(":")[0] as UnlockKind;
  return KINDS.includes(kind) ? kind : "other";
}

/** The kind an entry is shown with: a capital level wins over the path it also opens. */
export function nodeKind(node: Node): UnlockKind {
  const kinds = node.unlocks.map(unlockKind);
  return kinds.includes("branch") ? "branch" : (kinds[0] ?? "other");
}

/** Line drawings on a 16 × 16 grid, stroke in the current colour. */
const PATHS: Record<UnlockKind, string> = {
  building: "M2.5 7.5 L8 3 L13.5 7.5 M4 6.5 V13 H12 V6.5 M6.5 13 V9.5 H9.5 V13",
  extension: "M3 3 H13 V13 H3 Z M8 5.5 V10.5 M5.5 8 H10.5",
  capital: "M2.5 12 H13.5 M2.5 12 L2 5 L5.5 8 L8 3.5 L10.5 8 L14 5 L13.5 12",
  treaty: "M4 2.5 H12 V13.5 H4 Z M6 5.5 H10 M6 8 H10 M6 10.5 H8.5",
  ability: "M8 2 L9.6 6.4 L14 6.6 L10.6 9.4 L11.8 13.8 L8 11.3 L4.2 13.8 L5.4 9.4 L2 6.6 L6.4 6.4 Z",
  branch: "M8 14 V8 M8 8 L3.5 3.5 M8 8 L12.5 3.5 M3.5 3.5 H6 M3.5 3.5 V6 M12.5 3.5 H10 M12.5 3.5 V6",
  faction: "M4 14 V2.5 M4 3 H12 L10 5.5 L12 8 H4",
  road: "M5.5 2 L3.5 14 M10.5 2 L12.5 14 M8 3 V5 M8 7 V9 M8 11 V13",
  other: "M8 3 V9 M8 11.5 V12.5",
};

/** A small icon for the kind of a research entry (decorative; the info names the kind). */
export function KindIcon({ kind }: { kind: UnlockKind }) {
  return (
    <svg data-kind={kind} aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" style={{ flex: "none", opacity: 0.85 }}>
      <path d={PATHS[kind]} fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Upkeep without workers, named as resources ("foodPerRound" → food). */
const upkeepOf = (upkeep: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(upkeep).filter(([k, v]) => k !== "population" && typeof v === "number").map(([k, v]) => [k === "foodPerRound" ? "food" : k === "goldPerRound" ? "gold" : k, v as number]));

/** The lines for one unlock: costs, workers, effects or the treaty's and ability's own text. */
function unlockLines(mode: ModeData, loc: Loc, t: TFunction, unlock: string): string[] {
  const [kind, id = ""] = unlock.split(":");
  const lines: string[] = [];
  const part = (def: { cost: Record<string, number>; upkeep: Record<string, unknown>; effect: Parameters<typeof effectLines>[3] }) => {
    if (Object.keys(def.cost).length) lines.push(t("research.info.cost", { list: amountsText(mode, loc, def.cost) }));
    const workers = Number(def.upkeep.population ?? 0);
    if (workers > 0) lines.push(t("economy.workersNeeded", { count: workers }));
    lines.push(...effectLines(mode, loc, t, def.effect));
    const upkeep = upkeepOf(def.upkeep);
    if (Object.keys(upkeep).length) lines.push(t("economy.upkeep", { list: amountsText(mode, loc, upkeep) }));
  };
  if (kind === "building" && mode.buildings[id]) part(mode.buildings[id]!);
  else if (kind === "extension") {
    for (const [typeId, b] of Object.entries(mode.buildings)) {
      if (!b.extensions[id]) continue;
      lines.push(t("research.info.extensionOf", { name: partName(mode, loc, typeId) }));
      part(b.extensions[id]!);
    }
  } else if (kind === "capital") {
    const level = mode.buildings.capital?.levels?.[id];
    if (level) {
      if (Object.keys(level.cost).length) lines.push(t("research.info.cost", { list: amountsText(mode, loc, level.cost) }));
      // 0.11.0: only what the mode has (Burning Worlds: Credits per round, no people or research points).
      const people = "population" in mode.resources;
      const research = "research_points" in mode.resources;
      if (people && research) lines.push(t("research.info.capital", { people: level.populationCap, research: level.researchPerRound }));
      else if (people) lines.push(t("research.info.capitalPeople", { n: level.populationCap }));
      else if (research) lines.push(t("research.info.capitalResearch", { n: level.researchPerRound }));
      if (level.goldPerRound > 0) lines.push(t("research.info.capitalGold", { n: level.goldPerRound, res: resourceName(mode, loc, "gold") }));
      if (level.note) lines.push(loc(level.note));
    }
  } else if (kind === "treaty") lines.push(loc(mode.diplomacy.treaties[id as keyof ModeData["diplomacy"]["treaties"]]?.text));
  else if (kind === "ability") lines.push(loc(mode.abilities[id]?.text));
  else if (kind === "branch") lines.push(t("research.info.branch"));
  else if (kind === "faction") lines.push(t("research.info.faction"));
  else if (kind === "road") lines.push(t("research.info.road"));
  return lines.filter(Boolean);
}

/** What an entry is, what it is for and what it unlocks — behind its "i" (0.8.0). */
export function ResearchInfo({ id, mode, node, label }: { id: string; mode: ModeData; node: Node; label: string }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const kinds = [...new Set(node.unlocks.map(unlockKind))];
  return (
    <section id={id} aria-label={label} className="wf-research-info">
      <span className="wf-kicker" style={{ fontSize: 10 }}>{kinds.map((k) => t(`research.kind.${k}`)).join(" · ")}</span>
      {node.text && (
        <p data-purpose style={{ margin: 0 }}>
          {loc(node.text)}
        </p>
      )}
      <ul>
        {node.unlocks.flatMap((u) => unlockLines(mode, loc, t, u)).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
    </section>
  );
}
