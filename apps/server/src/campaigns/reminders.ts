import type { GameState } from "@warforge/engine";
import type { Db } from "../db.js";
import type { Mailer } from "../mail.js";
import { mailMembers } from "./repo.js";

const HOUR = 60 * 60_000;

/**
 * Appointment reminders (spec §5.3): one e-mail to everyone who accepted an appointment starting
 * within the next hour, for members with e-mail notifications on. Each appointment is reminded once.
 */
export async function sendDueReminders(db: Db, mail: Mailer, now: number): Promise<void> {
  if (!mail.enabled) return;
  const rows = db.all<{ id: string; name: string; state_json: string }>("SELECT id, name, state_json FROM campaigns WHERE status = 'active' AND state_json IS NOT NULL");
  for (const row of rows) {
    const state = JSON.parse(row.state_json) as GameState;
    for (const a of state.appointments ?? []) {
      const at = Date.parse(a.at);
      if (!(at > now && at <= now + HOUR)) continue;
      if (db.get("SELECT 1 AS x FROM reminders_sent WHERE campaign_id = ? AND appointment_id = ?", row.id, a.id)) continue;
      db.run("INSERT INTO reminders_sent (campaign_id, appointment_id) VALUES (?, ?)", row.id, a.id);
      for (const m of mailMembers(db, row.id)) {
        if (a.responses[m.playerId] !== "accepted") continue;
        await mail.send(m.email, `${row.name}: ${a.title} starts soon`, `Hello ${m.name},\n\n"${a.title}" (${row.name}) starts at ${a.at}.\n`).catch(() => undefined);
      }
      // The host (0.10.0): reminded of appointments he accepted or proposed himself.
      if (a.responses.host === "accepted" || a.createdBy === "host") {
        const h = db.get<{ email: string; display_name: string }>("SELECT u.email, u.display_name FROM campaigns c JOIN users u ON u.id = c.host_user_id WHERE c.id = ?", row.id);
        if (h) await mail.send(h.email, `${row.name}: ${a.title} starts soon`, `Hello ${h.display_name},\n\n"${a.title}" (${row.name}) starts at ${a.at}.\n`).catch(() => undefined);
      }
    }
  }
}

/** Checks for due reminders every 5 minutes; returns a function that stops it. */
export function startReminders(db: Db, mail: Mailer): () => void {
  const timer = setInterval(() => void sendDueReminders(db, mail, Date.now()).catch(() => undefined), 5 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
