import type { ModeData } from "@warforge/modes";
import type { ModeSummary } from "@warforge/shared";

/** What a client needs to know about a mode (wizard data); shared by the server and the offline Test mode. */
export function modeSummary(mode: ModeData, key: string = mode.meta.id): ModeSummary {
  return {
    id: key,
    base: mode.meta.id,
    latest: key === mode.meta.id,
    name: mode.meta.name,
    version: mode.meta.version,
    wip: mode.meta.wip,
    defaultTheme: mode.meta.defaultTheme,
    wizard: mode.mapgen.wizard,
    factions: Object.entries(mode.factions).map(([id, f]) => ({ id, name: f.name, resource: f.resource, ...(f.type ? { type: f.type } : {}), abilities: f.traits.map((x) => x.text) })),
    labels: mode.labels,
    mapgenDefaults: mode.mapgen.defaults,
    mapgenLimits: { hexCount: mode.mapgen.limits.hexCount },
    topology: mode.mapgen.topology,
    terrainNames: Object.fromEntries(Object.keys(mode.mapgen.defaults.weights).filter((k) => mode.terrain[k]).map((k) => [k, mode.terrain[k]!.name])),
    ...(mode.mapgen.wizardLabels ? { mapgenLabels: mode.mapgen.wizardLabels } : {}),
    ...(mode.factionTypes
      ? { factionTypes: Object.entries(mode.factionTypes).map(([id, ft]) => ({ id, name: ft.name, ...(ft.text ? { text: ft.text } : {}), resource: ft.resource.name, research: ft.research.map((r) => r.name), abilities: ft.abilities.map((a) => a.name) })) }
      : {}),
    ...(mode.mapgen.variants && Object.keys(mode.mapgen.variants).length > 0
      ? { mapVariants: Object.entries(mode.mapgen.variants).map(([id, v]) => ({ id, name: v.name, ...(v.hint ? { hint: v.hint } : {}), open: v.open.name, clusters: v.clusters.name, openPct: v.openPct })) }
      : {}),
    defaults: {
      apPerRound: mode.rules.ap.perRound,
      maxAp: mode.rules.ap.max,
      startingGold: mode.rules.startingGold,
      merchantThreshold: (mode.merchants as { threshold?: number } | null)?.threshold ?? 800,
    },
    missions: Object.entries(mode.missions).map(([id, m]) => ({ id, name: m.name })),
    diplomacy: mode.diplomacy.enabled,
    merchants: mode.merchants.enabled,
    ...(mode.rules.start.wagon ? { wagon: { goldBonusPct: mode.rules.start.wagon.goldBonusPct, settleRounds: mode.rules.start.wagon.settleRounds } } : {}),
  };
}
