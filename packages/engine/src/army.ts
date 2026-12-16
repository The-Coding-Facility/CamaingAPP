import type { ModeData } from "@warforge/modes";
import type { ForceState, GameState, PlayerId, Soldier } from "./types.js";

/** Next unique id with a prefix ("s12", "f13", …). */
export function newId(state: GameState, prefix: string): string {
  state.seq += 1;
  return `${prefix}${state.seq}`;
}

/** Population one soldier takes (spec §9.8): character 1; unit 4 per full 10 models, at least 4. */
export function soldierPopulation(mode: ModeData, s: Pick<Soldier, "kind" | "models">): number {
  const p = mode.units.population;
  if (s.kind === "character") return p.character;
  return Math.max(p.minPerUnit, p.perTenModels * Math.floor(s.models / 10));
}

/** Population held by a player's forces and running recruitments. */
export function armyPopulation(state: GameState, mode: ModeData, pid: PlayerId): number {
  let sum = 0;
  for (const f of Object.values(state.forces)) if (f.ownerId === pid) for (const s of f.soldiers) sum += soldierPopulation(mode, s);
  for (const r of state.recruitments) if (r.playerId === pid) sum += soldierPopulation(mode, r.soldier);
  return sum;
}

/** Map shape (spec §9.13): army = units + character (square), horde = 2+ units (triangle), else circle. */
export function forceShape(soldiers: Pick<Soldier, "kind">[]): "circle" | "triangle" | "square" {
  const characters = soldiers.filter((s) => s.kind === "character").length;
  const units = soldiers.length - characters;
  if (characters > 0 && units > 0) return "square";
  if (characters === 0 && units > 1) return "triangle";
  return "circle";
}

export const isAvailable = (s: Soldier) => !s.unavailableRounds;

/** Gold value of a force (spec §9.14: points = gold); unavailable soldiers left out by default. */
export function forcePoints(force: Pick<ForceState, "soldiers">, onlyAvailable = true): number {
  return force.soldiers.filter((s) => !onlyAvailable || isAvailable(s)).reduce((sum, s) => sum + s.points, 0);
}

/** Sum of a faction trait effect for a player (booleans count as 1). */
export function traitEffect(state: GameState, mode: ModeData, pid: PlayerId, key: string): number {
  const player = state.players[pid];
  const faction = mode.factions[player?.factionId ?? ""];
  let sum = 0;
  const count = (v: number | boolean | undefined) => {
    if (typeof v === "number") sum += v;
    else if (v === true) sum += 1;
  };
  for (const t of faction?.traits ?? []) count(t.effects[key]);
  // 0.13.0: researched entries with effects count like abilities.
  const done = player?.research.done ?? [];
  if (done.length > 0) {
    for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) for (const [id, n] of Object.entries(g.nodes)) if (n.effects && done.includes(id)) count(n.effects[key]);
  }
  return sum;
}

/** Every effect key the app applies (faction abilities, traits, researched entries). */
export const KNOWN_EFFECTS = [
  "foodConsumptionPct", "noFood", "farmOutputPct", "productionPct", "industryOutputPct", "growthEveryRounds", "recruitRoundsDelta",
  "cavalryRecruitRoundsDelta", "tacticalAdvantageAttack", "prestigePerBattle", "plunderMultiplier", "factionResourcePerKill", "factionResourcePerBattle",
  // 0.13.0
  "creditsPerField", "buildRoundsDelta", "apPerRound", "controlGainPct", "tacticalAdvantageDefence", "plunderPct", "factionResourcePerRound",
  "factionResourcePerField", "anyFactionItems", "creditsPct",
] as const;

/** 0.13.0: every effect key of a realm's abilities and researched entries, summed (for the view). */
export function allEffects(state: GameState, mode: ModeData, pid: PlayerId): Record<string, number> {
  const player = state.players[pid];
  const keys = new Set<string>();
  for (const t of mode.factions[player?.factionId ?? ""]?.traits ?? []) for (const k of Object.keys(t.effects)) keys.add(k);
  const done = player?.research.done ?? [];
  for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) for (const [id, n] of Object.entries(g.nodes)) if (n.effects && done.includes(id)) for (const k of Object.keys(n.effects)) keys.add(k);
  return Object.fromEntries([...keys].map((k) => [k, traitEffect(state, mode, pid, k)]));
}

/** The limit bucket a soldier counts against: characters together, units by type. */
export const limitKey = (s: Pick<Soldier, "kind" | "typeId">) => (s.kind === "character" ? "character" : s.typeId);

/** Per type: how many soldiers a player may have and has (recruitments included). */
export function unitLimits(state: GameState, mode: ModeData, pid: PlayerId): Record<string, { limit: number; used: number }> {
  const out: Record<string, { limit: number; used: number }> = {};
  for (const [id, t] of Object.entries(mode.units.types)) out[id] = { limit: t.baseLimit, used: 0 };
  for (const fid of state.fieldOrder) {
    const field = state.fields[fid]!;
    if (field.ownerId !== pid) continue;
    for (const inst of field.buildings) {
      if (inst.roundsLeft) continue;
      const def = mode.buildings[inst.typeId];
      if (!def) continue;
      const parts = [
        { key: "self", effect: def.effect },
        ...inst.extensions.map((e) => ({ key: e, effect: def.extensions[e]?.effect ?? {} })),
      ];
      for (const part of parts) {
        if ((inst.off ?? []).includes(part.key)) continue;
        const limits = (part.effect as Record<string, unknown>).unitLimit;
        if (limits && typeof limits === "object") for (const [type, n] of Object.entries(limits as Record<string, number>)) if (out[type]) out[type]!.limit += n;
      }
    }
  }
  const count = (s: Soldier) => {
    const k = limitKey(s);
    if (out[k]) out[k]!.used += 1;
  };
  for (const f of Object.values(state.forces)) if (f.ownerId === pid) f.soldiers.forEach(count);
  for (const r of state.recruitments) if (r.playerId === pid) count(r.soldier);
  return out;
}
