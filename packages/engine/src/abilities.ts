import type { ModeData } from "@warforge/modes";
import { forceShape } from "./army.js";
import { nodeUnlocks } from "./economy.js";
import { RuleError } from "./errors.js";
import type { FieldState, ForceId, GameEvent, GameState, PlayerId } from "./types.js";

/** Abilities a realm uses on purpose (spec §9.12); all others work by themselves once researched. */
export type AbilityCommand = { type: "useAbility"; abilityId: string; forceId?: ForceId; targetId?: PlayerId };
export const ABILITY_COMMANDS = new Set<string>(["useAbility"]);

export interface AbilityOption {
  id: string;
  /** Used on purpose (has a cost); passive abilities are always on. */
  active: boolean;
  /** Round from which it can be used again (null = ready, or passive). */
  readyFromRound: number | null;
}

/** True when the realm has researched the ability. */
export function knowsAbility(state: GameState, mode: ModeData, pid: PlayerId, abilityId: string): boolean {
  return (state.players[pid]?.research.done ?? []).some((n) => nodeUnlocks(mode, n).includes(`ability:${abilityId}`));
}

/** The realm's researched abilities in mode order. */
export function abilitiesOf(state: GameState, mode: ModeData, pid: PlayerId): AbilityOption[] {
  const p = state.players[pid];
  if (!p) return [];
  return Object.entries(mode.abilities)
    .filter(([id]) => knowsAbility(state, mode, pid, id))
    .map(([id, def]) => {
      const ready = p.abilityCooldowns[id] ?? 0;
      return { id, active: def.cost !== null, readyFromRound: def.cost !== null && ready > state.round ? ready : null };
    });
}

/** Spread Rumors: the realm may not trade on the world market this round. */
export function marketBarred(state: GameState, pid: PlayerId): boolean {
  return state.bans.some((b) => b.kind === "rumor" && b.target === pid && b.untilRound >= state.round);
}

/** Ceasefire: `moverId`'s forces may not enter `field` this round. */
export function ceasefireBlocks(state: GameState, moverId: PlayerId, field: FieldState): boolean {
  return !!field.ownerId && state.bans.some((b) => b.kind === "ceasefire" && b.by === field.ownerId && b.target === moverId && b.untilRound >= state.round);
}

/** Uses an active ability (mutates an already cloned state). */
export function applyAbilityCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: AbilityCommand, events: GameEvent[]): void {
  const p = state.players[actor]!;
  const def = mode.abilities[cmd.abilityId];
  if (!def || !knowsAbility(state, mode, actor, cmd.abilityId) || def.cost === null) throw new RuleError("ABILITY_LOCKED", "Research this ability first");
  if ((p.abilityCooldowns[cmd.abilityId] ?? 0) > state.round) throw new RuleError("ABILITY_COOLDOWN", "This ability is not ready yet");
  const target = (): PlayerId => {
    const t = cmd.targetId ? state.players[cmd.targetId] : undefined;
    if (!t || t.id === actor || t.eliminated) throw new RuleError("BAD_TARGET", "Choose another realm");
    return t.id;
  };
  // Check the order first, pay afterwards.
  let apply: () => void;
  switch (cmd.abilityId) {
    case "forced_march": {
      const force = cmd.forceId ? state.forces[cmd.forceId] : undefined;
      if (!force) throw new RuleError("UNKNOWN_FORCE");
      if (force.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
      if (forceShape(force.soldiers.filter((x) => !x.unavailableRounds)) !== "square") throw new RuleError("NOT_AN_ARMY", "Only an army can march on");
      apply = () => (force.freeMoves = (force.freeMoves ?? 0) + 1);
      break;
    }
    case "spread_rumors":
    case "ceasefire": {
      const t = target();
      const kind = cmd.abilityId === "ceasefire" ? "ceasefire" : "rumor";
      apply = () => {
        state.bans.push({ kind, by: actor, target: t, untilRound: state.round + (def.rounds ?? 1) - 1 });
        events.push({ round: state.round, kind: "abilityUsed", visibleTo: [actor, t], data: { abilityId: cmd.abilityId, by: actor, target: t } });
      };
      break;
    }
    default:
      throw new RuleError("ABILITY_LOCKED", "This ability works by itself");
  }
  for (const [res, v] of Object.entries(def.cost)) if ((p.resources[res] ?? 0) < v) throw new RuleError("NOT_ENOUGH_RESOURCES");
  for (const [res, v] of Object.entries(def.cost)) p.resources[res] = (p.resources[res] ?? 0) - v;
  p.abilityCooldowns[cmd.abilityId] = state.round + (def.cooldown ?? 1);
  apply();
}
