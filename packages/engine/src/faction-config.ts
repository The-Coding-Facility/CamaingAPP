import { ensureFactionResource, factionFromType, type ModeData } from "@warforge/modes";
import type { FactionConfig } from "@warforge/shared";
import { RuleError } from "./errors.js";

/**
 * 0.12.0: the campaign's mode with the factions created in the wizard. They replace the mode's factions (ids
 * faction_1 …); each is built from its faction type (0.13.0: the same function as the mode's own typed factions):
 * the type's special resource (named per faction), its 4 abilities and its 4 research entries as an own group that
 * only it researches. Research groups of the replaced factions are dropped. Applied once, when the campaign's mode
 * snapshot is taken. Without created factions the mode is returned as it is.
 */
export function applyFactionConfig(mode: ModeData, config: FactionConfig | undefined): ModeData {
  if (!config || config.factions.length === 0) return mode;
  const out = structuredClone(mode);
  out.factions = {};
  const tierId = Object.keys(out.research)[0];
  const created: string[] = [];
  config.factions.forEach((f, i) => {
    const type = mode.factionTypes?.[f.typeId];
    if (!type) throw new RuleError("UNKNOWN_FACTION_TYPE", `Unknown faction type "${f.typeId}"`);
    const id = `faction_${i + 1}`;
    created.push(id);
    const { faction, group } = factionFromType(id, { en: f.name.trim(), de: f.name.trim() }, f.typeId, type);
    out.factions[id] = faction;
    if (tierId) out.research[tierId]!.groups[id] = group;
  });
  for (const tier of Object.values(out.research)) {
    for (const [gid, g] of Object.entries(tier.groups)) if (g.factions && !g.factions.some((x) => created.includes(x))) delete tier.groups[gid];
  }
  ensureFactionResource(out);
  return out;
}
