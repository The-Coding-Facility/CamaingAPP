import type { ModeData } from "@warforge/modes";
import { forcePoints, newId } from "./army.js";
import { battleWatchers } from "./battle.js";
import { nextInt } from "./rng.js";
import { adjacentIds, fieldDistance } from "./topology.js";
import type { Battle, BattleSide, FieldId, ForceId, GameEvent, GameState, NeutralArmy, NeutralBase, PlayerId } from "./types.js";
import { isCombatForce } from "./wagon.js";

/**
 * Neutral armies and bases (0.12.0), only with the campaign's neutrals setting. Bases are placed when the game is
 * created, away from every start. At each round change a base sends out an army by chance (up to a limit per base).
 * Armies roam one step a round and attack the forces they walk into; realms attack them (and bases) by marching onto
 * them. Battles are played at the table; a won battle removes the army or the base. No control builds up on a field
 * with a base or an army, and an army stops the income of the field it stands on.
 */

export const neutralsOn = (state: GameState) => !!state.settings.neutrals?.enabled && !!state.neutrals;

export const armyAt = (state: GameState, fieldId: FieldId): NeutralArmy | undefined => state.neutrals?.armies.find((a) => a.fieldId === fieldId);
export const baseAt = (state: GameState, fieldId: FieldId): NeutralBase | undefined => state.neutrals?.bases.find((b) => b.fieldId === fieldId);

/** What a realm fights when it marches onto this field: an army first, else a base. */
export function neutralAt(state: GameState, mode: ModeData, fieldId: FieldId): { kind: "army" | "base"; id: string; points: number } | null {
  const a = armyAt(state, fieldId);
  if (a) return { kind: "army", id: a.id, points: a.points };
  const b = baseAt(state, fieldId);
  if (b) return { kind: "base", id: b.id, points: mode.battle.neutrals.basePoints };
  return null;
}

/** True if neutrals hold the field (no control builds up there). */
export const neutralHolds = (state: GameState, fieldId: FieldId) => !!armyAt(state, fieldId) || !!baseAt(state, fieldId);

/** Game creation: one base per `fieldsPerBase` fields (at least one), 3+ fields from every start and from each other. */
export function placeBases(state: GameState, mode: ModeData, starts: FieldId[]): NeutralBase[] {
  const cfg = mode.battle.neutrals;
  const fields = Object.values(state.fields);
  const want = Math.max(1, Math.floor(fields.length / cfg.fieldsPerBase));
  const held = [...new Set([...starts, ...fields.filter((f) => f.ownerId !== null).map((f) => f.id)])];
  let candidates = state.fieldOrder.filter((id) => {
    const f = state.fields[id]!;
    return f.ownerId === null && !f.camp && !!mode.terrain[f.terrain]?.passable && held.every((h) => fieldDistance(state, h, id) >= 3);
  });
  const bases: NeutralBase[] = [];
  while (bases.length < want && candidates.length > 0) {
    const pick = candidates[nextInt(state.rng, 0, candidates.length - 1)]!;
    bases.push({ id: newId(state, "nb"), fieldId: pick });
    candidates = candidates.filter((id) => fieldDistance(state, pick, id) >= 3);
  }
  return bases;
}

/** Round change: each base sends out an army by chance when its field is free and it is below its limit. */
export function spawnNeutrals(state: GameState, mode: ModeData, events: GameEvent[]): void {
  if (!neutralsOn(state)) return;
  const cfg = mode.battle.neutrals;
  const pct = state.settings.neutrals!.chancePct;
  for (const base of state.neutrals!.bases) {
    if (armyAt(state, base.fieldId)) continue;
    if (state.neutrals!.armies.filter((a) => a.baseId === base.id).length >= cfg.armiesPerBase) continue;
    if (pct <= 0 || nextInt(state.rng, 1, 100) > pct) continue;
    if (Object.values(state.forces).some((f) => f.fieldId === base.fieldId)) continue;
    const army: NeutralArmy = { id: newId(state, "na"), fieldId: base.fieldId, points: cfg.armyPoints, baseId: base.id };
    state.neutrals!.armies.push(army);
    events.push({ round: state.round, kind: "neutralSpawned", visibleTo: battleWatchers(state, mode, base.fieldId, []), data: { fieldId: base.fieldId } });
  }
}

/**
 * Step 1 of the round, after the realms' marches: every army that is not fighting steps to a random free neighbour
 * (passable, no base, no other army, no battle and no force that already fights this round). A neighbour with a
 * realm's combat force means a battle there, the army attacking; it only moves in if it wins.
 */
export function moveNeutrals(state: GameState, mode: ModeData, events: GameEvent[]): void {
  if (!neutralsOn(state)) return;
  const fighting = new Set(state.battles.flatMap((b) => (b.neutral?.kind === "army" ? [b.neutral.id] : [])));
  const engaged = new Set<ForceId>(state.battles.flatMap((b) => b.sides.flatMap((s) => s.forceIds)));
  const busy = new Set<FieldId>(state.battles.map((b) => b.fieldId));
  for (const id of state.battles.flatMap((b) => b.sides.flatMap((s) => s.forceIds))) {
    const f = state.forces[id];
    if (f) busy.add(f.fieldId);
  }
  const armies = [...state.neutrals!.armies].sort((a, b) => a.id.localeCompare(b.id));
  for (const army of armies) {
    if (fighting.has(army.id)) continue;
    const options = adjacentIds(state, army.fieldId).filter((id) => {
      const f = state.fields[id]!;
      if (!mode.terrain[f.terrain]?.passable || f.camp || busy.has(id)) return false;
      if (baseAt(state, id) || armyAt(state, id)) return false;
      return !Object.values(state.forces).some((x) => x.fieldId === id && engaged.has(x.id));
    });
    if (options.length === 0) continue;
    const target = options[nextInt(state.rng, 0, options.length - 1)]!;
    const there = Object.values(state.forces).filter((f) => f.fieldId === target && isCombatForce(f));
    if (there.length === 0) {
      army.fieldId = target;
      continue;
    }
    const byPlayer = new Map<PlayerId, ForceId[]>();
    for (const f of there) byPlayer.set(f.ownerId, [...(byPlayer.get(f.ownerId) ?? []), f.id]);
    const sides: BattleSide[] = [...byPlayer].map(([pid, ids]) => ({
      playerId: pid,
      role: "defender",
      forceIds: ids,
      from: {},
      points: ids.reduce((s, id) => s + forcePoints(state.forces[id]!), 0),
    }));
    sides.push({ playerId: "neutral", role: "attacker", forceIds: [], from: {}, points: army.points });
    const battle: Battle = { id: newId(state, "x"), round: state.round, fieldId: target, sides, neutral: { kind: "army", id: army.id }, reports: {}, fates: {}, status: "open" };
    state.battles.push(battle);
    busy.add(target);
    for (const f of there) engaged.add(f.id);
    const players = [...byPlayer.keys()];
    events.push({ round: state.round, kind: "battle", visibleTo: battleWatchers(state, mode, target, players), data: { battleId: battle.id, fieldId: target, players } });
  }
}

/** A won battle removes the army or the base. */
export function removeNeutral(state: GameState, n: { kind: "army" | "base"; id: string }): void {
  if (!state.neutrals) return;
  if (n.kind === "army") state.neutrals.armies = state.neutrals.armies.filter((a) => a.id !== n.id);
  else state.neutrals.bases = state.neutrals.bases.filter((b) => b.id !== n.id);
}
