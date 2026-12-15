import type { ModeData } from "@warforge/modes";
import type { TabId } from "./TabBar.js";

/** 0.11.0: does the mode have this resource (food, population, prestige, research points are optional)? */
export const modeHas = (mode: ModeData | undefined, resourceId: string): boolean => !mode || resourceId in mode.resources;

/** The resource research is paid with (research points, or Credits in Burning Worlds). */
export const researchCurrency = (mode: ModeData): string => mode.rules.research.currency;

/**
 * 0.11.0: pages only for what the mode has. Diplomacy can be switched off; edicts, abilities and the market
 * need entries. Without the mode data yet every page stays.
 */
export function modeShowsPage(mode: ModeData | undefined, tab: TabId): boolean {
  if (!mode) return true;
  switch (tab) {
    case "diplomacy":
      return mode.diplomacy.enabled;
    case "edicts":
      return Object.keys(mode.edicts.interventions).length + Object.keys(mode.edicts.rituals).length + Object.keys(mode.edicts.decrees).length > 0;
    case "abilities":
      return Object.keys(mode.abilities).length > 0;
    case "market":
      return Object.values(mode.resources).some((r) => r.market);
    default:
      return true;
  }
}
