import type { ModeData } from "@warforge/modes";
import { traitEffect } from "./army.js";
import { RuleError } from "./errors.js";
import { adjacentIds } from "./topology.js";
import { addMorale } from "./operations.js";
import { battleWatchers } from "./battle.js";
import { offerMerchant } from "./merchant.js";
import { nextInt } from "./rng.js";
import type { Battle, BattleReport, BattleSide, ForceState, GameEvent, GameState, Outcome, PlayerId, Soldier } from "./types.js";
import { neutralHolds, removeNeutral } from "./neutrals.js";

export type BattleCommand =
  | { type: "retreat"; battleId: string }
  | { type: "reportBattle"; battleId: string; winner: string; outcomes: Record<string, Outcome> }
  | { type: "rollFate"; battleId: string; soldierId: string; value?: number }
  | { type: "battleChoice"; battleId: string; choice: "takeOver" | "plunder" };

export const BATTLE_COMMANDS = new Set<string>(["retreat", "reportBattle", "rollFate", "battleChoice"]);

export function findBattle(state: GameState, battleId: string): Battle {
  const b = state.battles.find((x) => x.id === battleId);
  if (!b) throw new RuleError("UNKNOWN_BATTLE");
  return b;
}

const activeSides = (b: Battle) => b.sides.filter((s) => !s.retreated);

/** Soldiers of one side that fight (available ones), with their force. */
export function sideSoldiers(state: GameState, side: BattleSide): { force: ForceState; soldier: Soldier }[] {
  return side.forceIds.flatMap((id) => {
    const force = state.forces[id];
    return force ? force.soldiers.filter((s) => !s.unavailableRounds).map((soldier) => ({ force, soldier })) : [];
  });
}

/** The battle side and soldier for a soldier id. */
function soldierInBattle(state: GameState, b: Battle, soldierId: string) {
  for (const side of b.sides) for (const x of sideSoldiers(state, side)) if (x.soldier.id === soldierId) return { side, ...x };
  return null;
}

const validWinners = (b: Battle) => [...activeSides(b).map((s) => s.playerId), "draw"];

/** Keeps only outcomes that fit the soldier kind; others count as survived. */
export function cleanOutcomes(state: GameState, b: Battle, outcomes: Record<string, Outcome>, only?: PlayerId): Record<string, Outcome> {
  const out: Record<string, Outcome> = {};
  for (const [id, o] of Object.entries(outcomes)) {
    const found = soldierInBattle(state, b, id);
    if (!found || found.side.retreated || (only && found.side.playerId !== only)) throw new RuleError("NOT_IN_BATTLE", `Soldier ${id} does not fight here`);
    const ok = found.soldier.kind === "character" ? o === "survived" || o === "fallen" : o === "survived" || o === "belowHalf" || o === "destroyed";
    if (!ok) throw new RuleError("BAD_OUTCOME");
    if (o !== "survived") out[id] = o;
  }
  return out;
}

/** Sets the result and lists the fate rolls it needs (fallen characters, destroyed units). */
export function decide(state: GameState, mode: ModeData, b: Battle, result: BattleReport, events: GameEvent[]): void {
  b.result = result;
  b.status = "decided";
  b.fates = {};
  for (const [id, o] of Object.entries(result.outcomes)) if (o === "fallen" || o === "destroyed") b.fates[id] = { done: false };
  b.choice = undefined;
  tryResolve(state, mode, b, events);
}

/** Who may choose take over / plunder: the winning attacker on another player's claimed field. */
export function choiceNeeded(state: GameState, b: Battle): boolean {
  const w = b.result?.winner;
  if (!w || w === "draw" || w === "neutral" || b.neutral) return false;
  const owner = state.fields[b.fieldId]!.ownerId;
  return owner !== null && owner !== w && b.sides.some((s) => s.playerId === w && s.role === "attacker");
}

const involved = (b: Battle) => b.sides.flatMap((s) => (s.playerId === "neutral" ? [] : [s.playerId]));

/** A force leaves the battle field for a free neighbor (own field first); none free → it is lost. */
function displace(state: GameState, mode: ModeData, force: ForceState, events: GameEvent[]): void {
  const field = state.fields[force.fieldId]!;
  const free = adjacentIds(state, field.id)
    .map((id) => state.fields[id]!)
    .filter((f) => mode.terrain[f.terrain]?.passable && !neutralHolds(state, f.id) && !Object.values(state.forces).some((o) => o.ownerId !== force.ownerId && o.fieldId === f.id));
  free.sort((a, b) => Number(b.ownerId === force.ownerId) - Number(a.ownerId === force.ownerId));
  const dest = free[0];
  if (dest) {
    force.fieldId = dest.id;
    events.push({ round: state.round, kind: "forceRetreated", visibleTo: [force.ownerId], data: { forceId: force.id, to: dest.id } });
  } else {
    delete state.forces[force.id];
    events.push({ round: state.round, kind: "forceLost", visibleTo: [force.ownerId], data: { forceId: force.id, name: force.name } });
  }
}

const add = (state: GameState, pid: PlayerId, res: string, v: number) => {
  const p = state.players[pid];
  if (p && v) p.resources[res] = (p.resources[res] ?? 0) + v;
};

/** Applies the battle when result, rolls and choice are complete (spec §9.14). */
/** Morale (0.10.0): the battle record of every realm in the battle changes with the result. */
function recordMorale(mode: ModeData, state: GameState, b: Battle, winner: string): void {
  const cfg = mode.rules.morale;
  if (!cfg || winner === "draw") return;
  for (const pid of involved(b)) {
    const p = state.players[pid];
    if (p) addMorale(mode, p, pid === winner ? cfg.perWin : cfg.perLoss);
  }
}

function tryResolve(state: GameState, mode: ModeData, b: Battle, events: GameEvent[]): void {
  if (b.status !== "decided" || !b.result) return;
  if (Object.values(b.fates).some((f) => !f.done)) return;
  if (choiceNeeded(state, b) && !b.choice) return;
  const cfg = mode.battle;
  const winner = b.result.winner;
  const killed = new Map<PlayerId | "neutral", { characters: number; units: number; decimated: number; destroyed: number }>();
  const tally = (pid: PlayerId | "neutral") => {
    if (!killed.has(pid)) killed.set(pid, { characters: 0, units: 0, decimated: 0, destroyed: 0 });
    return killed.get(pid)!;
  };
  const d6 = cfg.injuries.unit.d6;
  const removeSoldier = (force: ForceState, id: string) => {
    const gone = force.soldiers.find((s) => s.id === id);
    force.soldiers = force.soldiers.filter((s) => s.id !== id);
    const owner = state.players[force.ownerId];
    if (gone && owner) owner.fallen = [...(owner.fallen ?? []), structuredClone(gone)].slice(-20);
  };

  // Losses and injuries.
  for (const [id, outcome] of Object.entries(b.result.outcomes)) {
    const found = soldierInBattle(state, b, id);
    if (!found) continue;
    const { side, force, soldier } = found;
    const t = tally(side.playerId);
    const fate = b.fates[id];
    const out = (rounds: number) => {
      soldier.unavailableRounds = rounds;
      soldier.outSince = state.round;
    };
    if (outcome === "belowHalf") out(cfg.unavailableRoundsBelowHalf);
    if (outcome === "destroyed") {
      t.destroyed += 1;
      const idx = d6.findIndex((e) => e.rolls.includes(fate?.first ?? 1));
      if (idx === 0) {
        t.units += 1;
        removeSoldier(force, id);
      } else if (idx === 1) {
        t.decimated += 1;
        soldier.models = Math.ceil(soldier.models / 2);
        out(cfg.unavailableRoundsBelowHalf);
      } else out(1); // regroups after 1 round
    }
    if (outcome === "fallen" && fate?.first !== undefined) {
      const entry = cfg.injuries.character.d3.find((e) => e.roll === fate.first);
      if (entry?.rollTwoD6 && fate.second !== undefined) {
        const roll = fate.second;
        if (roll === 2) {
          t.characters += 1;
          removeSoldier(force, id);
        } else if (roll === 3) {
          out(2); // returns the round after next
          soldier.experience = Math.min(1, (soldier.experience ?? 0) + 1);
        } else {
          const rounds = cfg.injuries.character.twoD6[String(roll) as keyof typeof cfg.injuries.character.twoD6]?.rounds;
          soldier.wounds.push({ text: `2d6:${roll}`, roll, roundsLeft: rounds ?? null });
        }
      }
    }
  }
  for (const side of b.sides) for (const id of side.forceIds) if (state.forces[id]?.soldiers.length === 0) delete state.forces[id];

  // Rewards (spec §9.14).
  for (const side of b.sides) {
    if (side.playerId === "neutral") continue;
    const pid = side.playerId;
    const enemyDestroyed = [...killed.entries()].filter(([k]) => k !== pid).reduce((s, [, v]) => s + v.destroyed, 0);
    add(state, pid, "gold", cfg.rewards.goldPerDestroyedEnemyUnit * enemyDestroyed);
    add(state, pid, "faction_resource", traitEffect(state, mode, pid, "factionResourcePerKill") * enemyDestroyed + traitEffect(state, mode, pid, "factionResourcePerBattle"));
    add(state, pid, "prestige", traitEffect(state, mode, pid, "prestigePerBattle"));
  }
  const field = state.fields[b.fieldId]!;
  const winnerSide = b.sides.find((s) => s.playerId === winner);
  const contested = !b.sides.some((s) => s.retreated);
  if (winner !== "draw" && winner !== "neutral" && winnerSide) {
    if (contested) {
      add(state, winner, "gold", cfg.rewards.winnerGold);
      add(state, winner, "prestige", cfg.rewards.winnerPrestige);
    }
    let plunder = 0;
    for (const [pid, v] of killed) if (pid !== winner) plunder += v.characters * cfg.plunder.perKilledCharacter + v.units * cfg.plunder.perKilledUnit + v.decimated * cfg.plunder.perDecimatedUnit;
    if (b.neutralPoints !== undefined) {
      plunder += cfg.neutralCamp.plunder;
      field.camp = false;
    }
    if (b.neutral) {
      // 0.12.0: a won battle removes the neutral army or base.
      plunder += b.neutral.kind === "army" ? cfg.neutrals.armyPlunder : cfg.neutrals.basePlunder;
      removeNeutral(state, b.neutral);
    }
    if (b.choice === "plunder") {
      const share = cfg.takeOverOrPlunder.plunderShareOfBuildCostPct / 100;
      const cost = field.buildings
        .filter((x) => x.typeId !== "capital")
        .reduce((s, x) => s + Object.values(mode.buildings[x.typeId]?.cost ?? {}).reduce((a, c) => a + c, 0), 0);
      plunder += Math.floor(cost * share);
      events.push({ round: state.round, kind: "fieldPlundered", visibleTo: involved(b), data: { fieldId: field.id } });
      field.buildings = field.buildings.filter((x) => x.typeId === "capital");
    }
    const mult = traitEffect(state, mode, winner, "plunderMultiplier");
    // 0.13.0: + % plunder from faction abilities and research.
    const pct = traitEffect(state, mode, winner, "plunderPct");
    add(state, winner, cfg.plunderResource ?? "plunder", Math.floor(plunder * (mult > 0 ? mult : 1) * (1 + pct / 100)));
    if (b.choice === "takeOver") {
      const old = field.ownerId;
      field.ownerId = null;
      field.controlBy = { [winner]: cfg.takeOverOrPlunder.takeOverControl };
      field.buildings = field.buildings.filter((x) => x.typeId !== "capital" && x.typeId !== "settlement");
      events.push({ round: state.round, kind: "fieldTakenOver", visibleTo: battleWatchers(state, mode, field.id, involved(b)), data: { fieldId: field.id, from: old, by: winner } });
    }
    if (winnerSide.role === "attacker") {
      for (const side of b.sides) {
        if (side.playerId === winner) continue;
        for (const id of side.forceIds) {
          const f = state.forces[id];
          if (f && f.fieldId === field.id) displace(state, mode, f, events);
        }
      }
      for (const id of winnerSide.forceIds) {
        const f = state.forces[id];
        if (f && winnerSide.from[id]) f.fieldId = field.id;
      }
    } else {
      // A defender that marched onto a neutral field and won takes it (0.10.0).
      for (const id of winnerSide.forceIds) {
        const f = state.forces[id];
        if (f && winnerSide.from[id]) f.fieldId = field.id;
      }
    }
    if (mode.merchants.enabled && contested && b.sides.reduce((s, x) => s + x.points, 0) >= state.settings.merchantThreshold) offerMerchant(state, mode, winner, events);
  } else if (winner === "neutral" && b.neutral?.kind === "army" && b.sides.some((s) => s.playerId === "neutral" && s.role === "attacker")) {
    // 0.12.0: an attacking neutral army that wins drives the realm's forces off and takes the field.
    for (const side of b.sides) for (const id of side.forceIds) {
      const f = state.forces[id];
      if (f && f.fieldId === field.id) displace(state, mode, f, events);
    }
    const army = state.neutrals?.armies.find((a) => a.id === b.neutral!.id);
    if (army) army.fieldId = field.id;
  }
  b.status = "resolved";
  recordMorale(mode, state, b, winner);
  events.push({ round: state.round, kind: "battleResolved", visibleTo: involved(b), data: { battleId: b.id, fieldId: b.fieldId, winner } });
}

/** Rolls (or takes a manual value for) the next die of a soldier's fate. */
export function rollFate(state: GameState, mode: ModeData, b: Battle, soldierId: string, value: number | undefined, events: GameEvent[]): void {
  if (b.status !== "decided") throw new RuleError("NOT_DECIDED");
  const fate = b.fates[soldierId];
  if (!fate || fate.done) throw new RuleError("NO_ROLL_NEEDED");
  if (value !== undefined && state.settings.lockManualDice) throw new RuleError("MANUAL_DICE_LOCKED", "The host locked manual dice");
  const found = soldierInBattle(state, b, soldierId);
  if (!found) throw new RuleError("NOT_IN_BATTLE");
  const character = found.soldier.kind === "character";
  const second = character && fate.first !== undefined;
  const [min, max] = second ? [2, 12] : character ? [1, 3] : [1, 6];
  if (value !== undefined && (!Number.isInteger(value) || value < min || value > max)) throw new RuleError("BAD_ROLL", `A roll from ${min} to ${max}`);
  const roll = value ?? (second ? nextInt(state.rng, 1, 6) + nextInt(state.rng, 1, 6) : nextInt(state.rng, 1, max));
  if (second) {
    fate.second = roll;
    fate.done = true;
  } else {
    fate.first = roll;
    const needsTwo = character && mode.battle.injuries.character.d3.find((e) => e.roll === roll)?.rollTwoD6;
    fate.done = !needsTwo;
  }
  events.push({ round: state.round, kind: "fateRolled", visibleTo: involved(b), data: { battleId: b.id, soldierId, roll, manual: value !== undefined } });
  tryResolve(state, mode, b, events);
}

/** Sets take over / plunder for the winning attacker. */
export function chooseFieldFate(state: GameState, mode: ModeData, b: Battle, choice: "takeOver" | "plunder", events: GameEvent[]): void {
  if (b.status !== "decided" || !choiceNeeded(state, b)) throw new RuleError("NO_CHOICE");
  b.choice = choice;
  tryResolve(state, mode, b, events);
}

/** Applies a player's battle command (intermission). */
export function applyBattleCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: BattleCommand, events: GameEvent[]): void {
  const b = findBattle(state, cmd.battleId);
  const side = b.sides.find((s) => s.playerId === actor);
  if (!side) throw new RuleError("NOT_INVOLVED");
  switch (cmd.type) {
    case "retreat": {
      if (b.status !== "open" || side.retreated) throw new RuleError("ALREADY_DECIDED");
      const cost = side.role === "attacker" ? mode.battle.retreat.attackerAp : mode.battle.retreat.defenderAp;
      const p = state.players[actor]!;
      if (p.ap < cost) throw new RuleError("NOT_ENOUGH_AP");
      p.ap -= cost;
      side.retreated = true;
      if (side.role === "defender") for (const id of side.forceIds) if (state.forces[id]?.fieldId === b.fieldId) displace(state, mode, state.forces[id]!, events);
      events.push({ round: state.round, kind: "battleRetreat", visibleTo: involved(b), data: { battleId: b.id, playerId: actor } });
      const left = activeSides(b);
      if (left.length === 1) {
        // Nobody left to fight: the remaining side wins without losses or rewards.
        b.result = { winner: left[0]!.playerId, outcomes: {} };
        b.status = "decided";
        b.fates = {};
        if (left[0]!.role === "defender" || !choiceNeeded(state, b)) {
          if (left[0]!.role === "attacker") for (const id of left[0]!.forceIds) if (state.forces[id] && left[0]!.from[id]) state.forces[id]!.fieldId = b.fieldId;
          b.status = "resolved";
          events.push({ round: state.round, kind: "battleResolved", visibleTo: involved(b), data: { battleId: b.id, fieldId: b.fieldId, winner: b.result.winner } });
        }
      }
      break;
    }
    case "reportBattle": {
      if (b.status !== "open") throw new RuleError("ALREADY_DECIDED");
      if (side.retreated) throw new RuleError("NOT_INVOLVED");
      if (!validWinners(b).includes(cmd.winner)) throw new RuleError("BAD_WINNER");
      b.reports[actor] = { winner: cmd.winner as BattleReport["winner"], outcomes: cleanOutcomes(state, b, cmd.outcomes, actor) };
      const players = activeSides(b).flatMap((s) => (s.playerId === "neutral" ? [] : [s.playerId]));
      const reports = players.map((pid) => b.reports[pid]);
      if (reports.every((r) => r) && reports.every((r) => r!.winner === reports[0]!.winner)) {
        decide(state, mode, b, { winner: reports[0]!.winner, outcomes: Object.assign({}, ...reports.map((r) => r!.outcomes)) }, events);
      } else if (reports.every((r) => r)) {
        events.push({ round: state.round, kind: "battleDisputed", visibleTo: involved(b), data: { battleId: b.id } });
      }
      break;
    }
    case "rollFate": {
      const found = soldierInBattle(state, b, cmd.soldierId);
      if (!found || found.side.playerId !== actor) throw new RuleError("NOT_YOUR_SOLDIER");
      rollFate(state, mode, b, cmd.soldierId, cmd.value, events);
      break;
    }
    case "battleChoice": {
      if (b.result?.winner !== actor) throw new RuleError("NOT_THE_WINNER");
      chooseFieldFate(state, mode, b, cmd.choice, events);
      break;
    }
  }
}
