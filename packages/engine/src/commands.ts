import { APPROVAL_COMMANDS, decideApproval, hasPendingApproval, upgradeSoldier, type ApprovalCommand } from "./approvals.js";
import type { ModeData } from "@warforge/modes";
import { ABILITY_COMMANDS, applyAbilityCommand, ceasefireBlocks, type AbilityCommand } from "./abilities.js";
import { applyArmyCommand, ARMY_COMMANDS, forceIsMerging, type ArmyCommand } from "./army-commands.js";
import { applyBattleCommand, BATTLE_COMMANDS, type BattleCommand } from "./battle-commands.js";
import { merchantBuy } from "./merchant.js";
import { applyEconomyCommand, ECONOMY_COMMANDS, type EconomyCommand } from "./economy-commands.js";
import { applyDiplomacyCommand, DIPLOMACY_COMMANDS, relation, type DiplomacyCommand } from "./diplomacy.js";
import { applyEmbassyCommand, EMBASSY_COMMANDS, type EmbassyCommand } from "./embassies.js";
import { applyEdictCommand, EDICT_COMMANDS, type EdictCommand } from "./edicts.js";
import { realmMods } from "./realm.js";
import { applySocialCommand, SOCIAL_COMMANDS, type SocialCommand } from "./social.js";
import { RuleError } from "./errors.js";
import { areAdjacent } from "./topology.js";
import { migrateState, newBuildingId } from "./migrate.js";
import { moveCost } from "./movement.js";
import type { FieldId, ForceId, GameEvent, GameState, PlayerId } from "./types.js";
import { updateExplored, visibleFieldIds } from "./vision.js";
import { chooseMission } from "./quests.js";
import { foundCapital } from "./wagon.js";
import { startOperation } from "./operations.js";
import { buildShips, transferShips } from "./supply-ships.js";
import { pruneResources } from "./resources.js";

export type Command =
  | { type: "planMove"; forceId: ForceId; to: FieldId }
  | { type: "cancelMove"; forceId: ForceId }
  | { type: "claimField"; fieldId: FieldId }
  | { type: "setReady"; ready: boolean }
  | { type: "merchantBuy"; offerId: string; lineId: string; amount: number }
  | EconomyCommand
  | ArmyCommand
  | BattleCommand
  | EdictCommand
  | DiplomacyCommand
  | SocialCommand
  | AbilityCommand
  | EmbassyCommand
  | { type: "chooseMission"; missionId: string }
  | { type: "foundCapital"; forceId: ForceId }
  | { type: "startOperation"; fieldId: FieldId; operationId: string }
  | { type: "buildShips"; fieldId: FieldId; count: number }
  | { type: "transferShips"; fromForceId: ForceId; toForceId?: ForceId; count: number }
  | ApprovalCommand;

/** Commands a player may give while battles are fought (intermission). */
const INTERMISSION_COMMANDS = new Set<string>([...BATTLE_COMMANDS, "setReady", "merchantBuy", "decideApproval"]);

function viewersOf(state: GameState, mode: ModeData, fieldId: FieldId): PlayerId[] {
  return Object.keys(state.players).filter((p) => visibleFieldIds(state, mode, p).has(fieldId));
}

/** Validates and applies a player's command. Never mutates `input`; throws RuleError. */
export function applyCommand(input: GameState, mode: ModeData, actor: PlayerId, cmd: Command): { state: GameState; events: GameEvent[] } {
  const state = structuredClone(migrateState(input, mode));
  const player = state.players[actor];
  if (!player) throw new RuleError("NOT_A_PLAYER");
  if (SOCIAL_COMMANDS.has(cmd.type)) {
    const events: GameEvent[] = [];
    applySocialCommand(state, actor, cmd as SocialCommand, events);
    state.log.push(...events);
    return { state, events };
  }
  if (state.phase === "ended") throw new RuleError("PHASE", "The campaign has ended");
  if (player.eliminated) throw new RuleError("ELIMINATED", "Your realm has fallen; you can still watch and chat");
  if (state.phase === "intermission" ? !INTERMISSION_COMMANDS.has(cmd.type) : BATTLE_COMMANDS.has(cmd.type)) {
    throw new RuleError("PHASE", state.phase === "intermission" ? "Only battle orders while battles are fought" : "There is no battle to fight");
  }
  const events: GameEvent[] = [];

  switch (cmd.type) {
    case "planMove": {
      const force = state.forces[cmd.forceId];
      if (!force) throw new RuleError("UNKNOWN_FORCE");
      if (force.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
      if (forceIsMerging(state, force.id)) throw new RuleError("MERGING", "This force is merging this round");
      const mods = realmMods(state, mode, actor);
      if (mods.noMove > 0) throw new RuleError("EXHAUSTED", "Your forces are exhausted this round");
      if (force.infected && mods.quarantine > 0) throw new RuleError("QUARANTINE", "Infected forces cannot move under quarantine");
      const to = state.fields[cmd.to];
      if (!to) throw new RuleError("UNKNOWN_FIELD");
      const fromId = force.plannedPath.at(-1) ?? force.fieldId;
      const from = state.fields[fromId]!;
      if (!areAdjacent(state, from.id, to.id)) throw new RuleError("NOT_ADJACENT");
      if (!mode.terrain[to.terrain]?.passable) throw new RuleError("IMPASSABLE");
      // The wagon (0.10.0) keeps out of foreign land and away from foreign forces.
      if (force.kind === "wagon" && ((to.ownerId && to.ownerId !== actor) || Object.values(state.forces).some((g) => g.ownerId !== actor && g.fieldId === to.id))) throw new RuleError("WAGON_BLOCKED", "The wagon cannot go there");
      // Treaties: no attacks on partners; only passage allows entering their land (spec §9.17).
      const others = new Set([...(to.ownerId && to.ownerId !== actor ? [to.ownerId] : []), ...Object.values(state.forces).filter((g) => g.fieldId === to.id && g.ownerId !== actor).map((g) => g.ownerId)]);
      for (const o of others) {
        const r = relation(state, mode, actor, o);
        if (r.noAttack && !r.passage) throw new RuleError("TREATY", "A treaty forbids attacking this realm");
      }
      if (ceasefireBlocks(state, actor, to)) throw new RuleError("CEASEFIRE", "A ceasefire keeps you out of this realm");
      if ((player.resources.gold ?? 0) < 0) throw new RuleError("NEGATIVE_GOLD", "Armies cannot move while gold is negative");
      if ((force.freeMoves ?? 0) > 0) {
        // Forced March: a free step that does not count as a move.
        force.freeMoves! -= 1;
        force.freeSteps = [...(force.freeSteps ?? []), force.plannedPath.length];
        force.plannedPath.push(to.id);
        break;
      }
      const cost = moveCost(state, mode, force, fromId, to.id);
      if (cost > player.ap) throw new RuleError("NOT_ENOUGH_AP");
      player.ap -= cost;
      force.plannedPath.push(to.id);
      force.movesThisRound += 1;
      break;
    }
    case "cancelMove": {
      const force = state.forces[cmd.forceId];
      if (!force) throw new RuleError("UNKNOWN_FORCE");
      if (force.ownerId !== actor) throw new RuleError("NOT_YOUR_FORCE");
      const last = force.plannedPath.at(-1);
      if (!last) throw new RuleError("NOTHING_TO_CANCEL");
      const index = force.plannedPath.length - 1;
      if (force.freeSteps?.includes(index)) {
        force.plannedPath.pop();
        force.freeSteps = force.freeSteps.filter((i) => i !== index);
        force.freeMoves = (force.freeMoves ?? 0) + 1;
        break;
      }
      const from = force.plannedPath.at(-2) ?? force.fieldId;
      const refund = moveCost(state, mode, force, from, last, force.movesThisRound);
      force.plannedPath.pop();
      force.movesThisRound -= 1;
      player.ap += refund;
      break;
    }
    case "claimField": {
      const field = state.fields[cmd.fieldId];
      if (!field) throw new RuleError("UNKNOWN_FIELD");
      const rules = mode.rules;
      if (field.ownerId !== null || !mode.terrain[field.terrain]?.claimable || (field.controlBy[actor] ?? 0) < rules.control.claimAt) {
        throw new RuleError("CANNOT_CLAIM");
      }
      if ((player.resources.prestige ?? 0) < rules.claim.prestige) throw new RuleError("NOT_ENOUGH_PRESTIGE");
      if (player.ap < rules.claim.ap) throw new RuleError("NOT_ENOUGH_AP");
      player.resources.prestige = (player.resources.prestige ?? 0) - rules.claim.prestige;
      player.ap -= rules.claim.ap;
      field.ownerId = actor;
      field.controlBy[actor] = 100;
      // 0.11.0: a mode without settlements (Burning Worlds) only takes the field.
      if (mode.buildings.settlement) field.buildings.push({ id: newBuildingId(state), typeId: "settlement", extensions: [] });
      updateExplored(state, mode, actor);
      events.push({ round: state.round, kind: "fieldClaimed", visibleTo: viewersOf(state, mode, field.id), data: { fieldId: field.id, playerId: actor } });
      break;
    }
    case "setReady": {
      if (cmd.ready && hasPendingApproval(state, actor)) throw new RuleError("APPROVAL_PENDING", "A purchase still waits for approval");
      player.ready = cmd.ready;
      break;
    }
    case "chooseMission": {
      chooseMission(state, mode, actor, cmd.missionId, events);
      break;
    }
    case "foundCapital": {
      foundCapital(state, mode, actor, cmd.forceId, events);
      break;
    }
    case "startOperation": {
      startOperation(state, mode, actor, cmd.fieldId, cmd.operationId, events);
      break;
    }
    case "buildShips": {
      buildShips(state, mode, actor, cmd.fieldId, cmd.count, events);
      break;
    }
    case "transferShips": {
      transferShips(state, mode, actor, cmd.fromForceId, cmd.toForceId, cmd.count, events);
      break;
    }
    case "merchantBuy": {
      merchantBuy(state, actor, cmd.offerId, cmd.lineId, cmd.amount, events);
      break;
    }
    default: {
      if (BATTLE_COMMANDS.has(cmd.type)) applyBattleCommand(state, mode, actor, cmd as BattleCommand, events);
      else if (APPROVAL_COMMANDS.has(cmd.type)) {
        const c = cmd as ApprovalCommand;
        if (c.type === "upgradeSoldier") upgradeSoldier(state, mode, actor, c, events);
        else decideApproval(state, mode, actor, c.requestId, c.decision, c.price, events);
      }
      else if (DIPLOMACY_COMMANDS.has(cmd.type)) {
        // 0.11.0: a mode without diplomacy (Burning Worlds) refuses every diplomatic step.
        if (!mode.diplomacy.enabled) throw new RuleError("DIPLOMACY_OFF", "This mode has no diplomacy");
        applyDiplomacyCommand(state, mode, actor, cmd as DiplomacyCommand, events);
      }
      else if (EDICT_COMMANDS.has(cmd.type)) applyEdictCommand(state, mode, actor, cmd as EdictCommand, events);
      else if (ARMY_COMMANDS.has(cmd.type)) applyArmyCommand(state, mode, actor, cmd as ArmyCommand, events);
      else if ((ECONOMY_COMMANDS as Set<string>).has(cmd.type)) applyEconomyCommand(state, mode, actor, cmd as EconomyCommand, events);
      else if (ABILITY_COMMANDS.has(cmd.type)) applyAbilityCommand(state, mode, actor, cmd as AbilityCommand, events);
      else if (EMBASSY_COMMANDS.has(cmd.type)) applyEmbassyCommand(state, mode, actor, cmd as EmbassyCommand, events);
      else throw new RuleError("UNKNOWN_COMMAND", JSON.stringify(cmd));
    }
  }
  state.log.push(...events);
  pruneResources(state, mode);
  return { state, events };
}

