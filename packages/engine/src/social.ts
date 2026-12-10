import { newId } from "./army.js";
import { RuleError } from "./errors.js";
import type { GameEvent, GameState, Message, PlayerId, Speaker } from "./types.js";

export type SocialCommand =
  | { type: "sendMessage"; channel: Message["channel"]; to?: Speaker; text: string }
  | { type: "proposeAppointment"; title: string; at: string; invitees: Speaker[]; battleId?: string }
  | { type: "answerAppointment"; appointmentId: string; answer: "accepted" | "declined" }
  | { type: "counterAppointment"; appointmentId: string; at: string }
  | { type: "deleteAppointment"; appointmentId: string };

/** Chat and calendar: allowed in every phase, for players and the host (spec §9.22). */
export const SOCIAL_COMMANDS = new Set<string>(["sendMessage", "proposeAppointment", "answerAppointment", "counterAppointment", "deleteAppointment"]);

const isPlayer = (state: GameState, who: Speaker | undefined | null): who is PlayerId => !!who && who !== "host" && !!state.players[who];
const players = (list: Speaker[]) => list.filter((x): x is PlayerId => x !== "host");

function checkDate(at: string): void {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(at) || Number.isNaN(Date.parse(at))) throw new RuleError("BAD_DATE", "Pick a date and time");
}

function appointmentOf(state: GameState, id: string) {
  const a = state.appointments.find((x) => x.id === id);
  if (!a) throw new RuleError("UNKNOWN_APPOINTMENT");
  return a;
}

/** Applies a chat or calendar command of a player or the host. Mutates `state`. */
export function applySocialCommand(state: GameState, actor: Speaker, cmd: SocialCommand, events: GameEvent[]): void {
  switch (cmd.type) {
    case "sendMessage": {
      const text = cmd.text.trim();
      if (!text) throw new RuleError("EMPTY_MESSAGE");
      if (text.length > 1000) throw new RuleError("TOO_LONG");
      let to: Speaker | null = null;
      if (cmd.channel === "direct") {
        if (!isPlayer(state, cmd.to) || cmd.to === actor) throw new RuleError("UNKNOWN_PLAYER");
        to = cmd.to;
      } else if (cmd.channel === "prayer") {
        if (actor === "host") throw new RuleError("BAD_CHANNEL", "The host answers prayers with direct messages");
        to = "host";
      }
      const seq = (state.messages.at(-1)?.seq ?? 0) + 1;
      state.messages.push({ id: newId(state, "m"), round: state.round, seq, from: actor, channel: cmd.channel, to, text });
      break;
    }
    case "proposeAppointment": {
      const title = cmd.title.trim();
      if (!title || title.length > 100) throw new RuleError("BAD_TITLE");
      checkDate(cmd.at);
      const invitees = [...new Set(cmd.invitees)].filter((x) => x !== actor);
      if (invitees.length === 0) throw new RuleError("NO_INVITEES");
      if (invitees.some((x) => x !== "host" && !state.players[x])) throw new RuleError("UNKNOWN_PLAYER");
      const responses: Record<string, "pending" | "accepted" | "declined"> = { [actor]: "accepted" };
      for (const x of invitees) responses[x] = "pending";
      state.appointments.push({ id: newId(state, "a"), title, at: cmd.at, createdBy: actor, invitees, responses, battleId: cmd.battleId ?? null, counterOf: null });
      const to = players(invitees);
      if (to.length > 0) events.push({ round: state.round, kind: "appointmentProposed", visibleTo: to, data: { title, at: cmd.at, by: actor } });
      break;
    }
    case "answerAppointment": {
      const a = appointmentOf(state, cmd.appointmentId);
      if (!a.invitees.includes(actor)) throw new RuleError("NOT_INVITED");
      a.responses[actor] = cmd.answer;
      if (isPlayer(state, a.createdBy)) events.push({ round: state.round, kind: "appointmentAnswered", visibleTo: [a.createdBy], data: { title: a.title, by: actor, answer: cmd.answer } });
      break;
    }
    case "counterAppointment": {
      const a = appointmentOf(state, cmd.appointmentId);
      if (!a.invitees.includes(actor)) throw new RuleError("NOT_INVITED");
      checkDate(cmd.at);
      a.responses[actor] = "declined";
      const invitees = [...a.invitees.filter((x) => x !== actor), ...(a.createdBy !== actor ? [a.createdBy] : [])];
      const responses: Record<string, "pending" | "accepted" | "declined"> = { [actor]: "accepted" };
      for (const x of invitees) responses[x] = "pending";
      state.appointments.push({ id: newId(state, "a"), title: a.title, at: cmd.at, createdBy: actor, invitees, responses, battleId: a.battleId, counterOf: a.id });
      if (isPlayer(state, a.createdBy)) events.push({ round: state.round, kind: "appointmentCountered", visibleTo: [a.createdBy], data: { title: a.title, by: actor, at: cmd.at } });
      break;
    }
    case "deleteAppointment": {
      const a = appointmentOf(state, cmd.appointmentId);
      if (actor !== "host" && a.createdBy !== actor) throw new RuleError("NOT_YOURS");
      state.appointments = state.appointments.filter((x) => x.id !== a.id);
      break;
    }
  }
}
