import { tx, type ModeData } from "@warforge/modes";
import { forcePoints, newId, traitEffect } from "./army.js";
import { fieldDistance } from "./topology.js";
import { isCombatForce } from "./wagon.js";
import { realmMorale } from "./operations.js";
import { nextInt } from "./rng.js";
import { visibleFieldIds } from "./vision.js";
import { realmMods } from "./realm.js";
import { hostile } from "./diplomacy.js";
import type { Battle, BattleSide, FieldId, ForceId, GameEvent, GameState, PlayerId } from "./types.js";
import { ceasefireBlocks } from "./abilities.js";
import { moveNeutrals, neutralAt } from "./neutrals.js";

/** Who learns about a battle: everybody when battles are public, otherwise those involved and those who can see the field. */
export function battleWatchers(state: GameState, mode: ModeData, fieldId: FieldId, involved: PlayerId[]): PlayerId[] | "all" {
  if (state.settings.visibleBattles) return "all";
  const seen = Object.keys(state.players).filter((p) => visibleFieldIds(state, mode, p).has(fieldId));
  return [...new Set([...involved, ...seen])];
}

/** Battles of the current round that still need results, rolls or a choice. */
export const openBattles = (state: GameState) => state.battles.filter((b) => b.status !== "resolved");

interface Clash {
  fieldId: FieldId;
  /** Forces that stopped to attack this field, with the field they stand on. */
  movers: Map<ForceId, FieldId>;
}

/**
 * Step 1 of the round (spec §9.5): planned marches run step by step. A step into a field with a foreign
 * force (standing there or arriving at the same step), into an enemy-claimed field or into a neutral camp
 * stops the force and starts a battle there. All other steps (peaceful moves) are applied.
 */
export function resolveMoves(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const pos = new Map<ForceId, FieldId>(Object.values(state.forces).map((f) => [f.id, f.fieldId]));
  const stopped = new Set<ForceId>();
  const clashes: Clash[] = [];
  const clashAt = (fieldId: FieldId) => {
    let c = clashes.find((x) => x.fieldId === fieldId);
    if (!c) clashes.push((c = { fieldId, movers: new Map() }));
    return c;
  };
  const maxLen = Math.max(0, ...Object.values(state.forces).map((f) => f.plannedPath.length));
  for (let k = 0; k < maxLen; k++) {
    const proposals = Object.values(state.forces).filter((f) => !stopped.has(f.id) && f.plannedPath[k] !== undefined);
    // Wagons and convoys (0.10.0) never fight: they neither stop at foes nor stop others.
    const fighters = proposals.filter(isCombatForce);
    const fighting = new Set<ForceId>();
    const halted = new Set<ForceId>();
    for (const f of proposals) {
      const target = f.plannedPath[k]!;
      const field = state.fields[target]!;
      const foe = (o: PlayerId) => hostile(state, mode, f.ownerId, o);
      const standing = Object.values(state.forces).some((g) => isCombatForce(g) && foe(g.ownerId) && pos.get(g.id) === target);
      const arriving = fighters.some((g) => foe(g.ownerId) && g.plannedPath[k] === target);
      const enemyField = field.ownerId !== null && foe(field.ownerId);
      const camp = field.camp && field.ownerId === null;
      const neutral = neutralAt(state, mode, target) !== null;
      if (ceasefireBlocks(state, f.ownerId, field)) halted.add(f.id);
      else if (isCombatForce(f) && (standing || arriving || enemyField || camp || neutral)) fighting.add(f.id);
    }
    for (const f of proposals) {
      if (halted.has(f.id)) {
        // A ceasefire stops the march at the border, without a battle.
        stopped.add(f.id);
        continue;
      }
      if (fighting.has(f.id)) {
        stopped.add(f.id);
        clashAt(f.plannedPath[k]!).movers.set(f.id, pos.get(f.id)!);
      } else pos.set(f.id, f.plannedPath[k]!);
    }
  }
  for (const f of Object.values(state.forces)) {
    f.fieldId = pos.get(f.id)!;
    f.plannedPath = [];
    f.movesThisRound = 0;
    delete f.freeMoves;
    delete f.freeSteps;
  }
  const used = new Set<ForceId>();
  for (const c of clashes) {
    const battle = createBattle(state, mode, c, used);
    if (!battle) continue;
    state.battles.push(battle);
    const players = battle.sides.flatMap((s) => (s.playerId === "neutral" ? [] : [s.playerId]));
    events.push({ round: state.round, kind: "battle", visibleTo: battleWatchers(state, mode, battle.fieldId, players), data: { battleId: battle.id, fieldId: battle.fieldId, players } });
  }
  // 0.12.0: neutral armies roam after the realms' marches.
  moveNeutrals(state, mode, events);
}

/** Builds the battle for one clash; forces already fighting elsewhere this round are left out. Null when nobody attacks. */
function createBattle(state: GameState, mode: ModeData, clash: Clash, used: Set<ForceId>): Battle | null {
  const field = state.fields[clash.fieldId]!;
  const movers = [...clash.movers.keys()].filter((id) => !used.has(id));
  if (movers.length === 0) return null;
  const moverOwners = new Set(movers.map((id) => state.forces[id]!.ownerId));
  // Forces standing on the field that belong to someone other than at least one mover.
  const standing = Object.values(state.forces)
    .filter((f) => f.fieldId === clash.fieldId && isCombatForce(f) && !used.has(f.id) && !clash.movers.has(f.id))
    .filter((f) => [...moverOwners].some((o) => hostile(state, mode, o, f.ownerId)))
    .map((f) => f.id);
  const byPlayer = new Map<PlayerId, ForceId[]>();
  for (const id of [...movers, ...standing]) {
    const owner = state.forces[id]!.ownerId;
    byPlayer.set(owner, [...(byPlayer.get(owner) ?? []), id]);
  }

  const points = (ids: ForceId[]) => ids.reduce((s, id) => s + forcePoints(state.forces[id]!), 0);
  const from = (ids: ForceId[]) => Object.fromEntries(ids.filter((id) => clash.movers.has(id)).map((id) => [id, clash.movers.get(id)!]));
  const sides: BattleSide[] = [];
  let neutralPoints: number | undefined;
  const neutral = neutralAt(state, mode, field.id);

  if (neutral) {
    // 0.12.0: a neutral army or base holds the field; every realm marching onto it attacks it.
    sides.push({ playerId: "neutral", role: "defender", forceIds: [], from: {}, points: neutral.points });
    for (const [pid, ids] of byPlayer) sides.push({ playerId: pid, role: "attacker", forceIds: ids, from: from(ids), points: points(ids) });
    for (const s of sides) for (const id of s.forceIds) used.add(id);
    return { id: newId(state, "x"), round: state.round, fieldId: field.id, sides, neutral: { kind: neutral.kind, id: neutral.id }, reports: {}, fates: {}, status: "open" };
  } else if (field.ownerId !== null) {
    // Claimed field: the owner defends, with reinforcements (spec §9.13).
    const owner = field.ownerId;
    const b = mode.battle.reinforcement;
    const recent = (state.lastAttacked[field.id] ?? -Infinity) >= state.round - b.repeatWithinRounds;
    const range = recent ? b.repeatRange : b.range;
    const defenders = new Set(byPlayer.get(owner) ?? []);
    for (const f of Object.values(state.forces)) {
      if (f.ownerId !== owner || !isCombatForce(f) || used.has(f.id) || defenders.has(f.id) || clash.movers.has(f.id)) continue;
      const at = state.fields[f.fieldId]!;
      if (at.ownerId === owner && fieldDistance(state, at.id, field.id) <= range) defenders.add(f.id);
    }
    byPlayer.delete(owner);
    for (const pid of [...byPlayer.keys()]) if (!hostile(state, mode, pid, owner)) byPlayer.delete(pid);
    if (byPlayer.size === 0) return null;
    sides.push({ playerId: owner, role: "defender", forceIds: [...defenders], from: from([...defenders]), points: points([...defenders]) });
    for (const [pid, ids] of byPlayer) sides.push({ playerId: pid, role: "attacker", forceIds: ids, from: from(ids), points: points(ids) });
    state.lastAttacked[field.id] = state.round;
  } else if (field.camp && byPlayer.size === 1) {
    neutralPoints = mode.battle.neutralCamp.points;
    sides.push({ playerId: "neutral", role: "defender", forceIds: [], from: {}, points: neutralPoints });
    for (const [pid, ids] of byPlayer) sides.push({ playerId: pid, role: "attacker", forceIds: ids, from: from(ids), points: points(ids) });
  } else {
    // Neutral field (0.10.0): a realm already standing there defends; if everybody arrived together the smallest
    // side defends (tie → random). The defender's friends stay out; everybody hostile to it attacks.
    if (byPlayer.size < 2) return null;
    const entries = [...byPlayer.entries()].map(([pid, ids]) => ({ pid, ids, pts: points(ids) }));
    const holders = entries.filter((e) => e.ids.some((id) => standing.includes(id))).sort((a, b) => b.pts - a.pts);
    let defender: PlayerId;
    if (holders[0]) defender = holders[0].pid;
    else {
      const min = Math.min(...entries.map((e) => e.pts));
      const smallest = entries.filter((e) => e.pts === min);
      defender = smallest[smallest.length > 1 ? nextInt(state.rng, 0, smallest.length - 1) : 0]!.pid;
    }
    const fighting = entries.filter((e) => e.pid === defender || hostile(state, mode, e.pid, defender));
    if (fighting.length < 2) return null;
    for (const e of fighting) sides.push({ playerId: e.pid, role: e.pid === defender ? "defender" : "attacker", forceIds: e.ids, from: from(e.ids), points: e.pts });
    sides.sort((a, b) => (a.role === b.role ? 0 : a.role === "defender" ? -1 : 1));
  }
  for (const s of sides) for (const id of s.forceIds) used.add(id);
  return { id: newId(state, "x"), round: state.round, fieldId: field.id, sides, ...(neutralPoints !== undefined ? { neutralPoints } : {}), reports: {}, fates: {}, status: "open" };
}

export interface BattleInfo {
  totalPoints: number;
  size: string;
  terrainPieces: number;
  /** Per player: own modifiers, net against the strongest opponent, what that allows. */
  advantage: Record<string, { score: number; net: number; texts: string[]; morale?: number }>;
}

/** Battlefield size, terrain pieces and tactical advantage (spec §9.14). Texts in English; the client localizes from the mode. */
export function battleInfo(state: GameState, mode: ModeData, battle: Battle): BattleInfo {
  const totalPoints = battle.sides.reduce((s, x) => s + x.points, 0);
  const band = mode.battle.fieldSizes.find((f) => f.maxPoints === null || totalPoints <= f.maxPoints) ?? mode.battle.fieldSizes.at(-1)!;
  const field = state.fields[battle.fieldId]!;
  const score = new Map<string, number>();
  const moraleOf = new Map<string, number>();
  const terrain = mode.terrain[field.terrain]?.tacticalAdvantage;
  for (const side of battle.sides) {
    let v = terrain ? (side.role === "attacker" ? terrain.attacker : terrain.defender) : 0;
    if (side.playerId !== "neutral") {
      const p = state.players[side.playerId]!;
      if (side.role === "attacker") v += traitEffect(state, mode, p.id, "tacticalAdvantageAttack");
      // 0.13.0: a defence bonus of faction abilities and research.
      if (side.role === "defender") v += traitEffect(state, mode, p.id, "tacticalAdvantageDefence");
      if (side.role === "defender" && field.ownerId === p.id) {
        for (const inst of field.buildings) {
          if (inst.roundsLeft) continue;
          const def = mode.buildings[inst.typeId];
          const effects = [def?.effect, ...inst.extensions.map((e) => def?.extensions[e]?.effect)];
          for (const e of effects) v += Number((e as Record<string, unknown> | undefined)?.tacticalAdvantageDefender ?? 0);
        }
      }
      if (p.starvingRounds > 0) v += mode.battle.hungerAdvantage;
      // Morale (0.10.0): +1 per full `advantagePer` points.
      if (mode.rules.morale) {
        const m = Math.floor(realmMorale(state, mode, p.id) / mode.rules.morale.advantagePer);
        moraleOf.set(p.id, m);
        v += m;
      }
      if (field.ownerId === p.id) v += realmMods(state, mode, p.id).tacticalHome;
    }
    score.set(side.playerId, v);
  }
  const advantage: BattleInfo["advantage"] = {};
  for (const side of battle.sides) {
    const own = score.get(side.playerId)!;
    const others = battle.sides.filter((x) => x.playerId !== side.playerId).map((x) => score.get(x.playerId)!);
    const net = own - (others.length ? Math.max(...others) : 0);
    advantage[side.playerId] = { score: own, net, texts: mode.battle.tacticalAdvantage.filter((t) => t.min <= net).map((t) => tx(t.text, "en")), ...(moraleOf.has(side.playerId) ? { morale: moraleOf.get(side.playerId)! } : {}) };
  }
  return { totalPoints, size: band.size, terrainPieces: band.terrain, advantage };
}
