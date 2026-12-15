import type { TFunction } from "i18next";
import type { EffectDef, ModeData } from "@warforge/modes";
import type { Localized } from "../state/localized.js";

export type Loc = (txt: Localized | undefined | null) => string;

/** "+20", "−20" (true minus sign) or "0". */
export const signed = (n: number): string => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : "0");

/** Whole numbers stay whole; fractions get one decimal. */
export const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export const resourceName = (mode: ModeData, loc: Loc, id: string): string => loc(mode.resources[id]?.name) || id;

/** 0.11.0: the mode's own word for gold when it is not "Gold" (Credits in Starfall and Burning Worlds); null otherwise. */
export const goldWord = (mode: ModeData, loc: Loc): string | null => {
  const name = resourceName(mode, loc, "gold");
  return name.toLowerCase() === "gold" ? null : name;
};

/** Name of a building, an extension (searched in every building) or a capital level. */
export function partName(mode: ModeData, loc: Loc, typeId: string, key = "self", level?: string): string {
  const def = mode.buildings[typeId];
  if (key !== "self") return loc(def?.extensions[key]?.name) || key;
  if (level && def?.levels?.[level]) return loc(def.levels[level]!.name);
  return loc(def?.name) || typeId;
}

/** A source label from the economy: a building id, an extension id or a rule name. */
export function sourceName(mode: ModeData, loc: Loc, t: TFunction, label: string): string {
  const rule = `economy.src.${label}`;
  if (t(rule) !== rule) return t(rule);
  if (mode.buildings[label]) return loc(mode.buildings[label]!.name);
  for (const b of Object.values(mode.buildings)) if (b.extensions[label]) return loc(b.extensions[label]!.name);
  return label;
}

/** "200 Gold · 50 Wood". */
export function amountsText(mode: ModeData, loc: Loc, amounts: Record<string, number>): string {
  return Object.entries(amounts)
    .filter(([, v]) => v !== 0)
    .map(([id, v]) => `${fmt(v)} ${resourceName(mode, loc, id)}`)
    .join(" · ");
}

/** Name of a research node (or its id). */
export function nodeName(mode: ModeData, loc: Loc, nodeId: string): string {
  for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) if (g.nodes[nodeId]) return loc(g.nodes[nodeId]!.name);
  return nodeId;
}

const humanize = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/Pct$/, "%").toLowerCase();

/** Readable lines for an effect block; unknown keys are shown humanized. */
export function effectLines(mode: ModeData, loc: Loc, t: TFunction, effect: EffectDef): string[] {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(effect)) {
    if (value === false || value === null || value === undefined) continue;
    if ((key === "produces" || key === "consumes") && typeof value === "object") {
      const list = amountsText(mode, loc, value as Record<string, number>);
      if (list) lines.push(t(`economy.effect.${key}`, { list }));
      continue;
    }
    const known = `economy.effect.${key}`;
    const word = key === "goldPerRound" ? goldWord(mode, loc) : null;
    if (typeof value === "number" && word) lines.push(t("economy.effect.goldPerRoundIn", { n: fmt(value), res: word }));
    else if (typeof value === "number" && t(known) !== known) lines.push(t(known, { n: fmt(value) }));
    else if (value === true) lines.push(t(known) !== known ? t(known) : humanize(key));
    else if (typeof value !== "object") lines.push(`${humanize(key)}: ${String(value)}`);
  }
  return lines;
}
