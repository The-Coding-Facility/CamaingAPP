import { priceOf, type ItemPick } from "./price-list.js";
import { approvalOn, requestApproval } from "./approvals.js";
import { hasResource } from "./resources.js";
import type { ModeData } from "@warforge/modes";
import { embassyStaff } from "./embassies.js";
import { armyPopulation, limitKey, newId, soldierPopulation, traitEffect, unitLimits } from "./army.js";
import { capitalOf } from "./economy.js";
import { RuleError } from "./errors.js";
import type { FieldId, ForceId, GameEvent, GameState, Gear, PlayerId, Soldier } from "./types.js";

/** What the recruit form sends (spec §9.13). */
export interface NewSoldier {
  kind: Soldier["kind"];
  name: string;
  typeId: string;
  heroType?: string;
  models: number;
  points: number;
  equipment: Gear[];
  skills: Gear[];
  notes?: string;
}

export type ArmyCommand =
  | { type: "recruit"; fieldId: FieldId; siteId: string; soldier: NewSoldier; items?: ItemPick[] }
  | { type: "cancelRecruit"; recruitmentId: string }
  | { type: "split"; forceId: ForceId; soldierIds: string[]; name: string }
  | { type: "merge"; fieldId: FieldId; soldierIds: string[]; name: string }
  | { type: "cancelMerge"; mergeId: string }
  | { type: "setSupply"; forceId: ForceId; good: string; on: boolean }
  | { type: "renameForce"; forceId: ForceId; name: string };

export const ARMY_COMMANDS = new Set<string>(["recruit", "cancelRecruit", "split", "merge", "cancelMerge", "setSupply", "renameForce"]);

const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** Sum of a numeric effect over a player's finished, switched-on buildings and extensions. */
export function playerEffect(state: GameState, mode: ModeData, pid: PlayerId, key: string): number {
  let sum = 0;
  for (const fid of state.fieldOrder) {
    const field = state.fields[fid]!;
    if (field.ownerId !== pid) continue;
    for (const inst of field.buildings) {
      if (inst.roundsLeft) continue;
      const def = mode.buildings[inst.typeId];
      if (!def) continue;
      if (!(inst.off ?? []).includes("self")) sum += num((def.effect as Record<string, unknown>)[key]);
      for (const e of inst.extensions) if (!(inst.off ?? []).includes(e)) sum += num((def.extensions[e]?.effect as Record<string, unknown> | undefined)?.[key]);
    }
  }
  return sum;
}

/** Capital and finished outposts (or other recruitment buildings) of a player, with their state. */
export function recruitmentSites(state: GameState, mode: ModeData, pid: PlayerId): { fieldId: FieldId; siteId: string; typeId: string; busy: boolean }[] {
  const sites: { fieldId: FieldId; siteId: string; typeId: string; busy: boolean }[] = [];
  const capital = capitalOf(state, pid);
  for (const fid of state.fieldOrder) {
    const field = state.fields[fid]!;
    if (field.ownerId !== pid) continue;
    for (const inst of field.buildings) {
      const isCapital = capital?.inst.id === inst.id;
      const recruits = (mode.buildings[inst.typeId]?.effect as Record<string, unknown> | undefined)?.recruitment === true;
      if (!isCapital && !(recruits && !inst.roundsLeft && !(inst.off ?? []).includes("self"))) continue;
      sites.push({ fieldId: fid, siteId: inst.id, typeId: inst.typeId, busy: state.recruitments.some((r) => r.siteId === inst.id) });
    }
  }
  return sites;
}

/** Recruitment time (spec §9.13): 1 round per started `goldPerRound` gold, faction and building modifiers, at least `minRounds`. */
export function recruitRounds(state: GameState, mode: ModeData, pid: PlayerId, s: Pick<NewSoldier, "kind" | "typeId" | "points">): number {
  const r = mode.units.recruitment;
  let rounds = Math.floor(s.points / r.goldPerRound) + 1;
  rounds += traitEffect(state, mode, pid, "recruitRoundsDelta");
  if (s.typeId === "cavalry") rounds += traitEffect(state, mode, pid, "cavalryRecruitRoundsDelta");
  rounds += playerEffect(state, mode, pid, "recruitTimeDelta");
  return Math.max(r.minRounds, rounds);
}

/** Every soldier name a player uses (forces and recruitments), lower case. */
function namesOf(state: GameState, pid: PlayerId): Set<string> {
  const names = new Set<string>();
  for (const f of Object.values(state.forces)) if (f.ownerId === pid) for (const s of f.soldiers) names.add(s.name.trim().toLowerCase());
  for (const r of state.recruitments) if (r.playerId === pid) names.add(r.soldier.name.trim().toLowerCase());
  return names;
}

/** Why the player cannot recruit this soldier at this site now (null = possible). */
export function recruitBlocker(state: GameState, mode: ModeData, pid: PlayerId, fieldId: FieldId, siteId: string, s: NewSoldier): string | null {
  const p = state.players[pid]!;
  const site = recruitmentSites(state, mode, pid).find((x) => x.siteId === siteId && x.fieldId === fieldId);
  if (!site) return "NOT_A_SITE";
  if (site.busy) return "SITE_BUSY";
  if (!mode.units.types[s.typeId] || s.typeId === "character") return "UNKNOWN_TYPE";
  if (!s.name.trim() || !Number.isInteger(s.models) || s.models < 1 || (s.kind === "character" && s.models !== 1) || s.points < 0) return "BAD_SOLDIER";
  if (namesOf(state, pid).has(s.name.trim().toLowerCase())) return "NAME_TAKEN";
  const limit = unitLimits(state, mode, pid)[limitKey(s)];
  if (!limit || limit.used >= limit.limit) return "LIMIT_REACHED";
  if (p.starvingRounds > 0) return "STARVING";
  if (hasResource(mode, "population") && armyPopulation(state, mode, pid) + embassyStaff(state, mode, pid) + soldierPopulation(mode, s) > (p.resources.population ?? 0)) return "NOT_ENOUGH_POPULATION";
  if ((p.resources.gold ?? 0) < s.points) return "NOT_ENOUGH_GOLD";
  return null;
}

/** Soldiers of a player that wait to be merged. */
export const mergingSoldiers = (state: GameState) => new Set(state.merges.flatMap((m) => m.soldierIds));

/** True if a force has a soldier in a pending merge. */
export const forceIsMerging = (state: GameState, forceId: ForceId) => {
  const merging = mergingSoldiers(state);
  return (state.forces[forceId]?.soldiers ?? []).some((s) => merging.has(s.id));
};

function ownForce(state: GameState, actor: PlayerId, forceId: ForceId) {
  const force = state.forces[forceId];
  if (!force) throw new RuleError("UNKNOWN_FORCE");
  if (force.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
  return force;
}

const cleanName = (name: string) => {
  const n = name.trim();
  if (!n) throw new RuleError("BAD_NAME", "A name is needed");
  return n.slice(0, 60);
};

/** Applies a recruitment, merge, split, supply or rename command (mutates `state`). */
export function applyArmyCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: ArmyCommand, _events: GameEvent[]): void {
  const p = state.players[actor]!;
  switch (cmd.type) {
    case "recruit": {
      // 0.12.0: equipment from the price list adds its costs to the soldier's points.
      const bought = priceOf(state, mode, actor, cmd.items);
      const soldier = { ...cmd.soldier, name: cmd.soldier.name.trim(), points: cmd.soldier.points + bought.cost, equipment: [...cmd.soldier.equipment, ...bought.gear] };
      const blocker = recruitBlocker(state, mode, actor, cmd.fieldId, cmd.siteId, soldier);
      if (blocker) throw new RuleError(blocker);
      p.resources.gold = (p.resources.gold ?? 0) - soldier.points;
      const { kind, name, typeId, heroType, models, points, equipment, skills, notes } = soldier;
      state.recruitments.push({
        id: newId(state, "r"),
        playerId: actor,
        fieldId: cmd.fieldId,
        siteId: cmd.siteId,
        roundsLeft: recruitRounds(state, mode, actor, soldier),
        soldier: { id: newId(state, "s"), kind, name, typeId, ...(heroType ? { heroType } : {}), models, points, equipment: equipment.slice(0, 20), skills: skills.slice(0, 20), ...(notes ? { notes } : {}), wounds: [] },
      });
      // 0.12.0: with purchase approval the recruit waits for the host (or deputy).
      if (approvalOn(state)) {
        const r = state.recruitments[state.recruitments.length - 1]!;
        r.pending = true;
        requestApproval(state, { playerId: actor, kind: "recruit", price: soldier.points, recruitmentId: r.id });
      }
      break;
    }
    case "cancelRecruit": {
      const r = state.recruitments.find((x) => x.id === cmd.recruitmentId && x.playerId === actor);
      if (!r) throw new RuleError("UNKNOWN_RECRUITMENT");
      p.resources.gold = (p.resources.gold ?? 0) + r.soldier.points;
      state.recruitments = state.recruitments.filter((x) => x !== r);
      state.approvals = (state.approvals ?? []).filter((x) => x.recruitmentId !== r.id);
      break;
    }
    case "split": {
      const force = ownForce(state, actor, cmd.forceId);
      if (force.plannedPath.length > 0) throw new RuleError("HAS_ORDERS", "Cancel the planned moves first");
      if (forceIsMerging(state, force.id)) throw new RuleError("MERGING");
      const picked = new Set(cmd.soldierIds);
      const moving = force.soldiers.filter((s) => picked.has(s.id));
      if (moving.length === 0 || moving.length !== picked.size || moving.length === force.soldiers.length) throw new RuleError("EMPTY_SELECTION");
      force.soldiers = force.soldiers.filter((s) => !picked.has(s.id));
      const id = newId(state, "f");
      state.forces[id] = { id, ownerId: actor, name: cleanName(cmd.name), fieldId: force.fieldId, soldiers: moving, plannedPath: [], movesThisRound: force.movesThisRound, supply: structuredClone(force.supply) };
      break;
    }
    case "merge": {
      const picked = new Set(cmd.soldierIds);
      const merging = mergingSoldiers(state);
      const forces = Object.values(state.forces).filter((f) => f.ownerId === actor && f.soldiers.some((s) => picked.has(s.id)));
      const found = forces.flatMap((f) => f.soldiers.filter((s) => picked.has(s.id)));
      if (found.length !== picked.size || picked.size === 0) throw new RuleError("EMPTY_SELECTION");
      if (forces.some((f) => f.fieldId !== cmd.fieldId)) throw new RuleError("NOT_SAME_FIELD");
      if (forces.length === 1 && forces[0]!.soldiers.length === picked.size) throw new RuleError("EMPTY_SELECTION", "These soldiers already form one force");
      if (found.some((s) => merging.has(s.id))) throw new RuleError("MERGING");
      if (forces.some((f) => f.plannedPath.length > 0)) throw new RuleError("HAS_ORDERS", "Cancel the planned moves first");
      state.merges.push({ id: newId(state, "m"), playerId: actor, fieldId: cmd.fieldId, soldierIds: [...picked], name: cleanName(cmd.name) });
      break;
    }
    case "cancelMerge": {
      const before = state.merges.length;
      state.merges = state.merges.filter((m) => !(m.id === cmd.mergeId && m.playerId === actor));
      if (state.merges.length === before) throw new RuleError("UNKNOWN_MERGE");
      break;
    }
    case "setSupply": {
      const force = ownForce(state, actor, cmd.forceId);
      if (!mode.units.supply.goods[cmd.good]) throw new RuleError("UNKNOWN_GOOD");
      const cur = force.supply[cmd.good] ?? { on: false, streak: 0 };
      force.supply[cmd.good] = { on: cmd.on, streak: cur.streak };
      break;
    }
    case "renameForce": {
      ownForce(state, actor, cmd.forceId).name = cleanName(cmd.name);
      break;
    }
  }
}
