import type { LocalizedText, ModeData } from "@warforge/modes";
import type { FactionConfig } from "@warforge/shared";
import { RuleError } from "./errors.js";

const join = (a: LocalizedText, b: LocalizedText): LocalizedText => ({ en: `${a.en}: ${b.en}`, de: `${a.de}: ${b.de}` });

/**
 * 0.12.0: the campaign's mode with the factions created in the wizard. They replace the mode's factions (ids
 * faction_1 …); each gets its type's special resource (named per faction, resource id faction_resource), its 4
 * abilities as traits and its 4 research entries as an own group in the first research tier that only it can
 * research. Applied once, when the campaign's mode snapshot is taken. Without created factions the mode is returned
 * as it is.
 */
export function applyFactionConfig(mode: ModeData, config: FactionConfig | undefined): ModeData {
  if (!config || config.factions.length === 0) return mode;
  const out = structuredClone(mode);
  out.factions = {};
  const tierId = Object.keys(out.research)[0];
  config.factions.forEach((f, i) => {
    const type = mode.factionTypes?.[f.typeId];
    if (!type) throw new RuleError("UNKNOWN_FACTION_TYPE", `Unknown faction type "${f.typeId}"`);
    const id = `faction_${i + 1}`;
    const name = { en: f.name.trim(), de: f.name.trim() };
    out.factions[id] = { name, resource: type.resource.name, traits: type.abilities.map((a, n) => ({ id: `${f.typeId}_${n + 1}`, text: join(a.name, a.text), effects: { ...a.effects } })) };
    if (tierId) {
      out.research[tierId]!.groups[id] = {
        name,
        exclusive: false,
        factions: [id],
        nodes: Object.fromEntries(type.research.map((r, n) => [`${id}_r${n + 1}`, { name: r.name, cost: r.cost, unlocks: [], ...(r.text ? { text: r.text } : {}) }])),
      };
    }
  });
  out.resources.faction_resource ??= { name: { en: "Faction resource", de: "Fraktionsressource" }, start: 0, max: null, market: null, saleOnly: false };
  return out;
}
