import type { EdictDef, ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import { applyEffect, checkTarget, type EffectTarget } from "./realm.js";
import type { FieldId, GameEvent, GameState, PlayerId } from "./types.js";

export type EdictCommand =
  | { type: "issueEdict"; edictId: string; fieldId?: FieldId; targetPlayerId?: PlayerId; soldierId?: string }
  | { type: "setDecree"; decreeId: string; on: boolean };

export const EDICT_COMMANDS = new Set<string>(["issueEdict", "setDecree"]);

/** An intervention or a ritual. */
export function edictDef(mode: ModeData, id: string): EdictDef | undefined {
  return mode.edicts.interventions[id] ?? mode.edicts.rituals[id];
}

/** What issuing the edict costs now: base cost, prestige rising with each use (spec §9.16). */
export function edictCost(state: GameState, mode: ModeData, pid: PlayerId, id: string): Record<string, number> {
  const def = edictDef(mode, id);
  if (!def) return {};
  const cost = { ...def.cost };
  const uses = state.players[pid]?.edicts.uses[id] ?? 0;
  if (def.costGrowthPerUse) cost.prestige = (cost.prestige ?? 0) + def.costGrowthPerUse * uses;
  return cost;
}

/** Why the realm cannot issue the edict now, or null. */
export function edictBlocker(state: GameState, mode: ModeData, pid: PlayerId, id: string): string | null {
  const def = edictDef(mode, id);
  const p = state.players[pid];
  if (!def || !p) return "UNKNOWN_EDICT";
  if (def.faction && def.faction !== p.factionId) return "NOT_YOUR_FACTION";
  if ((p.edicts.cooldowns[id] ?? 0) > state.round) return "COOLDOWN";
  for (const [res, v] of Object.entries(edictCost(state, mode, pid, id))) {
    if (res === "ap" ? p.ap < v : (p.resources[res] ?? 0) < v) return `NOT_ENOUGH_${res.toUpperCase()}`;
  }
  return null;
}

/** Applies an edict command of `actor` (orders phase only, checked by the caller). Mutates `state`. */
export function applyEdictCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: EdictCommand, events: GameEvent[]): void {
  const p = state.players[actor]!;
  if (cmd.type === "setDecree") {
    if (!mode.edicts.decrees[cmd.decreeId]) throw new RuleError("UNKNOWN_DECREE");
    const active = p.edicts.decrees.includes(cmd.decreeId);
    if (cmd.on && !active) p.edicts.decrees.push(cmd.decreeId);
    if (!cmd.on) p.edicts.decrees = p.edicts.decrees.filter((d) => d !== cmd.decreeId);
    events.push({ round: state.round, kind: cmd.on ? "decreeIssued" : "decreeRevoked", visibleTo: [actor], data: { decreeId: cmd.decreeId } });
    return;
  }
  const blocker = edictBlocker(state, mode, actor, cmd.edictId);
  if (blocker) throw new RuleError(blocker);
  const def = edictDef(mode, cmd.edictId)!;
  const target: EffectTarget = { fieldId: cmd.fieldId, targetPlayerId: cmd.targetPlayerId, soldierId: cmd.soldierId };
  checkTarget(state, mode, actor, def.effect, target);
  for (const [res, v] of Object.entries(edictCost(state, mode, actor, cmd.edictId))) {
    if (res === "ap") p.ap -= v;
    else p.resources[res] = (p.resources[res] ?? 0) - v;
  }
  p.edicts.uses[cmd.edictId] = (p.edicts.uses[cmd.edictId] ?? 0) + 1;
  p.edicts.cooldowns[cmd.edictId] = state.round + def.cooldown;
  events.push({ round: state.round, kind: "edictIssued", visibleTo: [actor], data: { edictId: cmd.edictId, ...target } });
  applyEffect(state, mode, actor, cmd.edictId, def.effect, target, events, def.discoveryChancePct ?? 0);
}

/** Pays every active decree's upkeep; a decree the realm cannot pay lapses. Mutates `state`. */
export function payDecrees(state: GameState, mode: ModeData, events: GameEvent[]): void {
  for (const p of Object.values(state.players)) {
    for (const id of [...p.edicts.decrees]) {
      const upkeep = mode.edicts.decrees[id]?.upkeep ?? {};
      if (Object.entries(upkeep).every(([res, v]) => (p.resources[res] ?? 0) >= v)) {
        for (const [res, v] of Object.entries(upkeep)) p.resources[res] = (p.resources[res] ?? 0) - v;
      } else {
        p.edicts.decrees = p.edicts.decrees.filter((d) => d !== id);
        events.push({ round: state.round, kind: "decreeLapsed", visibleTo: [p.id], data: { decreeId: id } });
      }
    }
  }
}
