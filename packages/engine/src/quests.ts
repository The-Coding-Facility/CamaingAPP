import { newId } from "./army.js";
import { RuleError } from "./errors.js";
import type { GameEvent, GameState, Quest } from "./types.js";

/** A quest as the host writes it; `immediately` shows it this round, otherwise from the next. */
export type QuestInput = Omit<Quest, "id" | "status" | "showFromRound"> & { id?: string; immediately: boolean };

const audience = (q: Quest) => (q.visibleTo === "all" ? ("all" as const) : [...new Set([...q.visibleTo, ...q.participants])]);

function goods(rec: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (!Number.isInteger(v) || v < 0) throw new RuleError("BAD_AMOUNT");
    if (v > 0) out[k] = v;
  }
  return out;
}

/** Creates or edits a quest (host only, spec §9.21). Mutates `state`. */
export function saveQuest(state: GameState, input: QuestInput, events: GameEvent[]): void {
  const name = input.name.trim();
  if (!name) throw new RuleError("EMPTY_NAME");
  const known = (ids: string[]) => ids.every((id) => !!state.players[id]);
  if (!known(input.participants) || (input.visibleTo !== "all" && !known(input.visibleTo))) throw new RuleError("UNKNOWN_PLAYER");
  if (input.deadlineRound !== null && input.deadlineRound < state.round) throw new RuleError("BAD_DEADLINE");
  const fields = {
    name,
    story: input.story.trim(),
    objective: input.objective.trim(),
    reward: goods(input.reward),
    penalty: goods(input.penalty),
    participants: [...new Set(input.participants)],
    visibleTo: input.visibleTo === "all" ? ("all" as const) : [...new Set(input.visibleTo)],
    deadlineRound: input.deadlineRound,
    showFromRound: input.immediately ? state.round : state.round + 1,
  };
  const existing = input.id ? state.quests.find((q) => q.id === input.id) : undefined;
  if (input.id && !existing) throw new RuleError("UNKNOWN_QUEST");
  if (existing) Object.assign(existing, fields);
  else {
    const q: Quest = { id: newId(state, "q"), status: "open", ...fields };
    state.quests.push(q);
    if (input.immediately) events.push({ round: state.round, kind: "questAdded", visibleTo: audience(q), data: { questId: q.id, name: q.name } });
  }
}

/** Ends a quest: done pays the reward, failed takes the penalty (never below 0). Mutates `state`. */
export function resolveQuest(state: GameState, questId: string, status: "done" | "failed", events: GameEvent[]): void {
  const q = state.quests.find((x) => x.id === questId);
  if (!q) throw new RuleError("UNKNOWN_QUEST");
  if (q.status !== "open") throw new RuleError("QUEST_CLOSED");
  q.status = status;
  for (const pid of q.participants) {
    const p = state.players[pid];
    if (!p) continue;
    for (const [res, v] of Object.entries(status === "done" ? q.reward : q.penalty)) p.resources[res] = Math.max(0, (p.resources[res] ?? 0) + (status === "done" ? v : -v));
  }
  events.push({ round: state.round, kind: "questResolved", visibleTo: audience(q), data: { questId: q.id, name: q.name, status } });
}

/** End of a round: open quests whose last round ends now fail. Mutates `state`. */
export function expireQuests(state: GameState, events: GameEvent[]): void {
  for (const q of state.quests) if (q.status === "open" && q.deadlineRound !== null && q.deadlineRound <= state.round) resolveQuest(state, q.id, "failed", events);
}

/** Start of a round: quests shown from now on are announced. */
export function announceQuests(state: GameState, events: GameEvent[]): void {
  for (const q of state.quests) if (q.status === "open" && q.showFromRound === state.round) events.push({ round: state.round, kind: "questAdded", visibleTo: audience(q), data: { questId: q.id, name: q.name } });
}
