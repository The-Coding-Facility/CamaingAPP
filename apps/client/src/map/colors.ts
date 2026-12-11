import type { FieldView, PlayerId } from "@warforge/engine";

export type AtlasView = "normal" | "diplomatic" | "economic";

export interface Fill {
  fill: string;
  stroke: string;
  opacity: number;
}

const DIPLO = { own: "#9be59b", allied: "#2f7d32", enemy: "#e5484d", neutral: "#7d7570", unexplored: "#000000" };
const ECON = { claimed: "#e5484d", built: "#e2c044", full: "#4fbf6a" };
const UNKNOWN = "#1b1d24";

/** Mixes a hex colour with white (amount 0–1) — used for the light "claimed" tint. */
function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number) => Math.round(((n >> shift) & 255) + (255 - ((n >> shift) & 255)) * amount);
  return `#${[16, 8, 0].map((s) => ch(s).toString(16).padStart(2, "0")).join("")}`;
}

/** Paper tone the Fantasy map's colours are aged towards. */
const PAPER = [216, 191, 143] as const;

/**
 * Fantasy: a colour as old ink on parchment — a third of its saturation gone, then mixed 35 % with the paper tone.
 * Used for terrain and owner colours on the parchment map.
 */
export function aged(hex: string): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const grey = 0.3 * rgb[0]! + 0.59 * rgb[1]! + 0.11 * rgb[2]!;
  return `#${rgb
    .map((c, i) => {
      const muted = c + (grey - c) * 0.35;
      return Math.round(muted + (PAPER[i]! - muted) * 0.35)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

const isCapital = (f: FieldView) => !!f.buildings?.some((b) => b.typeId === "capital");

/**
 * Colours of a field in the three Atlas views (spec §9.20).
 * Normal: terrain colour, owner colour as border plus a light (claimed) or strong (built/full) tint.
 * Diplomatic: own light green, allied dark green, enemy red, neutral grey, unexplored black.
 * Economic: only own fields — claimed red, built yellow, full/capital green; everything else faded.
 */
export function fieldFill(field: FieldView, view: AtlasView, me: PlayerId | null, colors: Record<PlayerId, string>, terrainColors: Record<string, string> = {}): Fill {
  const unexplored = field.visibility === "unexplored";
  const owner = field.ownerId === "unknown" ? null : field.ownerId;
  const fog = field.visibility === "explored" ? 0.7 : 1;
  const terrain = terrainColors[field.terrain] ?? UNKNOWN;

  if (view === "diplomatic") {
    if (unexplored) return { fill: DIPLO.unexplored, stroke: "#222", opacity: 1 };
    if (!owner) return { fill: DIPLO.neutral, stroke: "#5e5853", opacity: fog };
    if (owner === me) return { fill: DIPLO.own, stroke: "#5fae5f", opacity: fog };
    return { fill: DIPLO.enemy, stroke: "#a3282c", opacity: fog };
  }

  if (view === "economic") {
    if (!me || owner !== me) return { fill: unexplored ? UNKNOWN : terrain, stroke: "rgba(0,0,0,.25)", opacity: 0.3 };
    const fill = isCapital(field) || field.stage === "full" ? ECON.full : field.stage === "built" ? ECON.built : ECON.claimed;
    return { fill, stroke: "rgba(0,0,0,.35)", opacity: 1 };
  }

  if (unexplored) return { fill: UNKNOWN, stroke: "rgba(255,255,255,.06)", opacity: 1 };
  if (!owner) return { fill: terrain, stroke: "rgba(0,0,0,.25)", opacity: fog };
  const c = colors[owner] ?? "#999999";
  const strong = field.stage === "built" || field.stage === "full" || isCapital(field);
  return { fill: strong ? tint(c, 0.15) : tint(c, 0.6), stroke: c, opacity: fog };
}
