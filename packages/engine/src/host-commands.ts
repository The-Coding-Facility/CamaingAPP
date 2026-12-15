import { setPriceList } from "./price-list.js";
import type { PriceList } from "@warforge/shared";
import { decideApproval, type ApprovalDecision } from "./approvals.js";
import { pruneResources } from "./resources.js";
import { dropIfEmpty } from "./supply-ships.js";
import type { ModeData } from "@warforge/modes";
import { chooseFieldFate, cleanOutcomes, decide, findBattle, rollFate } from "./battle-commands.js";
import { RuleError } from "./errors.js";
import { triggerCatastrophe } from "./events.js";
import { createOffer, treatyBlocker } from "./diplomacy.js";
import { resolveQuest, saveQuest, type QuestInput } from "./quests.js";
import { applySocialCommand, SOCIAL_COMMANDS, type SocialCommand } from "./social.js";
import { endCampaign } from "./victory.js";
import { migrateState } from "./migrate.js";
import type { BattleReport, GameEvent, GameState, Gear, Outcome, Soldier, TreatyKind, Wound } from "./types.js";

/** Fields of a soldier the host may change (spec §8: edit armies → player notified). */
export interface SoldierPatch {
  name?: string;
  heroType?: string;
  typeId?: string;
  models?: number;
  points?: number;
  equipment?: Gear[];
  skills?: Gear[];
  notes?: string;
  wounds?: Wound[];
  unavailableRounds?: number;
  experience?: number;
}

export type HostCommand =
  | { type: "decideBattle"; battleId: string; winner: string; outcomes: Record<string, Outcome> }
  | { type: "rollFate"; battleId: string; soldierId: string; value?: number }
  | { type: "battleChoice"; battleId: string; choice: "takeOver" | "plunder" }
  | { type: "editSoldier"; forceId: string; soldierId: string; patch: SoldierPatch }
  | { type: "removeSoldier"; forceId: string; soldierId: string }
  | { type: "triggerCatastrophe"; catastropheId: string; fieldIds?: string[] }
  | { type: "createOffer"; from: string; to: string; kind: TreatyKind }
  | { type: "setTeam"; playerId: string; team: string | null }
  | { type: "saveQuest"; quest: QuestInput }
  | { type: "resolveQuest"; questId: string; status: "done" | "failed" }
  | { type: "setResources"; playerId: string; resources: Record<string, number> }
  | { type: "announce"; to: string[] | "all"; text: string }
  | { type: "removePlayer"; playerId: string }
  | { type: "updateSettings"; patch: Partial<Pick<GameState["settings"], "inactiveHost" | "lockManualDice" | "randomEvents" | "visibleBattles" | "purchaseApproval">> }
  | { type: "endCampaign"; winners: string[] }
  | { type: "decideApproval"; requestId: string; decision: ApprovalDecision; price?: number }
  | { type: "setPriceList"; list: PriceList | null }
  | SocialCommand;

function soldierOf(state: GameState, forceId: string, soldierId: string): { force: GameState["forces"][string]; soldier: Soldier } {
  const force = state.forces[forceId];
  const soldier = force?.soldiers.find((s) => s.id === soldierId);
  if (!force || !soldier) throw new RuleError("UNKNOWN_SOLDIER");
  return { force, soldier };
}

/** Applies a host command (any phase). Never mutates `input`; throws RuleError. */
export function applyHostCommand(input: GameState, mode: ModeData, cmd: HostCommand): { state: GameState; events: GameEvent[] } {
  const state = structuredClone(migrateState(input, mode));
  const events: GameEvent[] = [];
  if (state.phase === "ended" && !SOCIAL_COMMANDS.has(cmd.type)) throw new RuleError("PHASE", "The campaign has ended");
  switch (cmd.type) {
    case "decideBattle": {
      const b = findBattle(state, cmd.battleId);
      if (b.status === "resolved") throw new RuleError("ALREADY_DECIDED");
      const winners = [...b.sides.filter((s) => !s.retreated).map((s) => s.playerId), "draw"];
      if (!winners.includes(cmd.winner)) throw new RuleError("BAD_WINNER");
      decide(state, mode, b, { winner: cmd.winner as BattleReport["winner"], outcomes: cleanOutcomes(state, b, cmd.outcomes) }, events);
      break;
    }
    case "rollFate": {
      rollFate(state, mode, findBattle(state, cmd.battleId), cmd.soldierId, cmd.value, events);
      break;
    }
    case "battleChoice": {
      chooseFieldFate(state, mode, findBattle(state, cmd.battleId), cmd.choice, events);
      break;
    }
    case "editSoldier": {
      const { force, soldier } = soldierOf(state, cmd.forceId, cmd.soldierId);
      const p = cmd.patch;
      if (p.typeId !== undefined && (!mode.units.types[p.typeId] || p.typeId === "character")) throw new RuleError("UNKNOWN_TYPE");
      if (p.models !== undefined && (!Number.isInteger(p.models) || p.models < 1 || (soldier.kind === "character" && p.models !== 1))) throw new RuleError("BAD_SOLDIER");
      if (p.points !== undefined && (!Number.isInteger(p.points) || p.points < 0)) throw new RuleError("BAD_SOLDIER");
      if (p.name !== undefined) {
        const name = p.name.trim();
        const taken = Object.values(state.forces).some((f) => f.ownerId === force.ownerId && f.soldiers.some((s) => s.id !== soldier.id && s.name.trim().toLowerCase() === name.toLowerCase()));
        if (!name || taken) throw new RuleError("NAME_TAKEN");
        soldier.name = name;
      }
      for (const key of ["heroType", "typeId", "models", "points", "equipment", "skills", "notes", "wounds", "experience"] as const) {
        if (p[key] !== undefined) (soldier as unknown as Record<string, unknown>)[key] = structuredClone(p[key]);
      }
      if (p.unavailableRounds !== undefined) {
        if (p.unavailableRounds > 0) soldier.unavailableRounds = p.unavailableRounds;
        else delete soldier.unavailableRounds;
      }
      events.push({ round: state.round, kind: "soldierEdited", visibleTo: [force.ownerId], data: { forceId: force.id, soldierId: soldier.id, name: soldier.name } });
      break;
    }
    case "removeSoldier": {
      const { force, soldier } = soldierOf(state, cmd.forceId, cmd.soldierId);
      force.soldiers = force.soldiers.filter((s) => s.id !== soldier.id);
      dropIfEmpty(state, force);
      events.push({ round: state.round, kind: "soldierRemoved", visibleTo: [force.ownerId], data: { forceId: force.id, soldierId: soldier.id, name: soldier.name } });
      break;
    }
    case "sendMessage":
    case "proposeAppointment":
    case "answerAppointment":
    case "counterAppointment":
    case "deleteAppointment":
      if (SOCIAL_COMMANDS.has(cmd.type)) applySocialCommand(state, "host", cmd, events);
      break;
    case "triggerCatastrophe":
      triggerCatastrophe(state, mode, cmd.catastropheId, cmd.fieldIds, events);
      break;
    case "createOffer": {
      if (!mode.diplomacy.enabled) throw new RuleError("DIPLOMACY_OFF", "This mode has no diplomacy");
      const blocker = treatyBlocker(state, mode, cmd.from, cmd.to, cmd.kind, true);
      if (blocker) throw new RuleError(blocker);
      createOffer(state, mode, { from: cmd.from, to: cmd.to, kind: cmd.kind, byHost: true }, events);
      break;
    }
    case "setResources": {
      const p = state.players[cmd.playerId];
      if (!p) throw new RuleError("UNKNOWN_PLAYER");
      if (Object.values(cmd.resources).some((v) => !Number.isInteger(v) || v < 0)) throw new RuleError("BAD_AMOUNT");
      Object.assign(p.resources, cmd.resources);
      events.push({ round: state.round, kind: "hostChangedResources", visibleTo: [p.id], data: { resources: cmd.resources } });
      break;
    }
    case "announce": {
      const text = cmd.text.trim();
      if (!text) throw new RuleError("EMPTY_MESSAGE");
      if (cmd.to !== "all" && (cmd.to.length === 0 || cmd.to.some((id) => !state.players[id]))) throw new RuleError("UNKNOWN_PLAYER");
      events.push({ round: state.round, kind: "hostEvent", visibleTo: cmd.to === "all" ? "all" : [...cmd.to], data: { text } });
      break;
    }
    case "removePlayer": {
      const p = state.players[cmd.playerId];
      if (!p) throw new RuleError("UNKNOWN_PLAYER");
      p.eliminated = true;
      p.ready = false;
      for (const [id, f] of Object.entries(state.forces)) if (f.ownerId === p.id) delete state.forces[id];
      state.recruitments = state.recruitments.filter((r) => r.playerId !== p.id);
      state.merges = state.merges.filter((m) => m.playerId !== p.id);
      state.approvals = (state.approvals ?? []).filter((r) => r.playerId !== p.id);
      if (state.settings.purchaseApproval?.deputy === p.id) state.settings.purchaseApproval.deputy = null;
      for (const f of Object.values(state.fields)) {
        if (f.ownerId === p.id) Object.assign(f, { ownerId: null, buildings: [], controlBy: {} });
        delete f.controlBy[p.id];
      }
      state.diplomacy.offers = state.diplomacy.offers.filter((o) => o.from !== p.id && o.to !== p.id);
      state.diplomacy.treaties = state.diplomacy.treaties.filter((t) => !t.parties.includes(p.id));
      state.diplomacy.shipments = state.diplomacy.shipments.filter((x) => x.from !== p.id && x.to !== p.id);
      events.push({ round: state.round, kind: "playerRemoved", visibleTo: "all", data: { playerId: p.id } });
      break;
    }
    case "setPriceList": {
      setPriceList(state, cmd.list, events);
      break;
    }
    case "decideApproval": {
      decideApproval(state, mode, "host", cmd.requestId, cmd.decision, cmd.price, events);
      break;
    }
    case "updateSettings": {
      const allowed = ["inactiveHost", "lockManualDice", "randomEvents", "visibleBattles"] as const;
      for (const k of allowed) if (typeof cmd.patch[k] === "boolean") state.settings[k] = cmd.patch[k]!;
      const pa = cmd.patch.purchaseApproval;
      if (pa) {
        if (typeof pa.enabled !== "boolean" || (pa.deputy !== null && !state.players[pa.deputy])) throw new RuleError("BAD_SETTINGS");
        state.settings.purchaseApproval = { enabled: pa.enabled, deputy: pa.deputy };
        // Switched off: whatever waited counts now.
        if (!pa.enabled) {
          for (const r of state.recruitments) delete r.pending;
          for (const req of state.approvals ?? []) if (req.kind === "upgrade") decideApproval(state, mode, "host", req.id, "approve", undefined, events);
          state.approvals = [];
        }
      }
      events.push({ round: state.round, kind: "settingsChanged", visibleTo: "all", data: { patch: cmd.patch } });
      break;
    }
    case "endCampaign": {
      if (state.phase === "ended") throw new RuleError("PHASE", "The campaign has ended");
      if (cmd.winners.some((id) => !state.players[id])) throw new RuleError("UNKNOWN_PLAYER");
      endCampaign(state, [...new Set(cmd.winners)], "host", events);
      break;
    }
    case "saveQuest":
      saveQuest(state, cmd.quest, events);
      break;
    case "resolveQuest":
      resolveQuest(state, cmd.questId, cmd.status, events);
      break;
    case "setTeam": {
      const p = state.players[cmd.playerId];
      if (!p) throw new RuleError("UNKNOWN_PLAYER");
      p.team = cmd.team?.trim() || null;
      events.push({ round: state.round, kind: "teamSet", visibleTo: "all", data: { playerId: p.id, team: p.team } });
      break;
    }
  }
  state.log.push(...events);
  pruneResources(state, mode);
  return { state, events };
}
