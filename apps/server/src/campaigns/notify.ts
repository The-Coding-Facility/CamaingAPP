import type { GameState } from "@warforge/engine";
import type { Db } from "../db.js";
import type { Mailer } from "../mail.js";
import { mailMembers, type CampaignRow } from "./repo.js";

/**
 * E-mail notifications after a change (spec §5.3): a new round, and battles a member fights in.
 * Only members who switched e-mail notifications on get mail; sending never blocks or fails the request.
 */
export function mailChanges(db: Db, mail: Mailer, row: CampaignRow, before: GameState | null, after: GameState, publicUrl: string): void {
  if (!mail.enabled) return;
  const link = `${publicUrl.replace(/\/$/, "")}/#/campaign/${row.id}`;
  const newRound = !before || after.round > before.round;
  const battlesStarted = after.phase === "intermission" && before?.phase !== "intermission";
  if (!newRound && !battlesStarted) return;
  for (const m of mailMembers(db, row.id)) {
    const send = (subject: string, text: string) => void mail.send(m.email, subject, text).catch(() => undefined);
    if (newRound) send(`${row.name}: Round ${after.round} has started`, `Hello ${m.name},\n\nround ${after.round} of "${row.name}" has started.\n\n${link}\n`);
    const fights = after.battles.some((b) => b.sides.some((s) => s.playerId === m.playerId));
    if (battlesStarted && fights) send(`${row.name}: You are in a battle`, `Hello ${m.name},\n\nyour realm fights a battle in round ${after.round} of "${row.name}". Report the result in the battle window.\n\n${link}\n`);
  }
}
