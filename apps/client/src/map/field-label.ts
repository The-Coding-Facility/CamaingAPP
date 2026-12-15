import type { TFunction } from "i18next";
import type { ModeData } from "@warforge/modes";
import type { Localized } from "../state/localized.js";

type Loc = (txt: Localized | undefined | null) => string;

/** Galaxy maps (0.10.0): planets joined by routes instead of touching hexes. */
export const isRoutesMap = (mode: Pick<ModeData, "mapgen">): boolean => mode.mapgen.topology === "routes";

/**
 * The name of a field: "Field 3,-1" on hex maps, "Planet K-251" on routes maps (the mode's word for a field,
 * or the campaign's own word from `labels`). Planets are never named by their drawing coordinates.
 */
export function fieldLabel(t: TFunction, loc: Loc, mode: ModeData, field: { id: string; q: number; r: number } | undefined | null, labels?: Record<string, string>): string {
  if (!field) return "";
  const own = labels?.field?.trim() || loc(mode.labels.field);
  // 0.11.0: hex fields carry the mode's word too ("Territory 3,-1" in Burning Worlds, "Field 3,-1" in Crowns and Blades).
  if (!isRoutesMap(mode)) return own ? t("campaign.fieldAt", { word: own, q: field.q, r: field.r }) : t("campaign.field", { q: field.q, r: field.r });
  const word = own || t("campaign.planet");
  return t("campaign.namedField", { word, name: field.id });
}

/**
 * Whether a mode knows roads at all (0.10.1): a road building, a building or extension that counts as road, or
 * research that unlocks roads. Starfall has none, so its screens say nothing about roads.
 */
export function modeHasRoads(mode: Pick<ModeData, "buildings" | "research">): boolean {
  if (mode.buildings.road) return true;
  for (const b of Object.values(mode.buildings)) {
    if ((b.effect as Record<string, unknown>).road === true) return true;
    for (const e of Object.values(b.extensions)) if ((e.effect as Record<string, unknown>).road === true) return true;
  }
  return Object.values(mode.research).some((tier) => Object.values(tier.groups).some((g) => Object.values(g.nodes).some((n) => n.unlocks.some((u) => u.startsWith("road")))));
}
