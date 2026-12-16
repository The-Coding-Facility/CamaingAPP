import type { LocalizedText } from "./text.js";
import type { FactionDef, FactionTypeDef, ModeData } from "./types.js";

export type ResearchGroupDef = ModeData["research"][string]["groups"][string];

const join = (a: LocalizedText, b: LocalizedText): LocalizedText => ({ en: `${a.en}: ${b.en}`, de: `${a.de}: ${b.de}` });

/** The special resource every faction type pays its own research with (named per faction). */
export const FACTION_RESOURCE = "faction_resource";

/**
 * 0.13.0: a faction of a faction type — the type's special resource (named per faction), its 4 abilities as traits,
 * and its 4 research entries as an own group (only this faction researches it; paid with the special resource).
 * Used for the mode's own factions (`type:` in factions.yaml) and for factions created in the wizard.
 */
export function factionFromType(id: string, name: LocalizedText, typeId: string, type: FactionTypeDef): { faction: FactionDef; group: ResearchGroupDef } {
  const faction: FactionDef = {
    name,
    type: typeId,
    resource: type.resource.name,
    traits: type.abilities.map((a, n) => ({ id: `${typeId}_${n + 1}`, text: join(a.name, a.text), effects: { ...a.effects } })),
  };
  const group: ResearchGroupDef = {
    name,
    exclusive: false,
    factions: [id],
    nodes: Object.fromEntries(
      type.research.map((r, n) => [`${id}_r${n + 1}`, { name: r.name, cost: r.cost, unlocks: [], currency: FACTION_RESOURCE, ...(r.text ? { text: r.text } : {}), ...(r.effects ? { effects: { ...r.effects } } : {}) }]),
    ),
  };
  return { faction, group };
}

/** Adds the special resource to a mode that does not list it yet. */
export function ensureFactionResource(mode: ModeData): void {
  mode.resources[FACTION_RESOURCE] ??= { name: { en: "Faction resource", de: "Fraktionsressource" }, start: 0, max: null, market: null, saleOnly: false };
}
