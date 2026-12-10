import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Appointment, Command, HostCommand, PlayerView, SocialCommand } from "@warforge/engine";
import { Button } from "../components/Button.js";
import { speakerName } from "./realm-text.js";

export interface AppointmentDraft {
  title: string;
  invitees: string[];
  battleId?: string;
}

interface Props {
  view: PlayerView;
  busy: boolean;
  draft: AppointmentDraft | null;
  onDraftUsed(): void;
  onCommand(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
}

/** "2026-12-21T19:00" (local time, from an input) → ISO; "" when empty or invalid. */
export const toIso = (local: string) => {
  const d = new Date(local);
  return local && !Number.isNaN(d.getTime()) ? d.toISOString() : "";
};

/** Calendar (spec §9.22): proposals, answers, counter-proposals; battles can be scheduled here. */
export function CalendarTab({ view, busy, draft, onDraftUsed, onCommand, onHostCommand }: Props) {
  const { t } = useTranslation();
  const me = view.me?.id ?? "host";
  const send = (cmd: SocialCommand) => (view.me ? onCommand(cmd) : onHostCommand(cmd));
  const people = [...view.players.filter((p) => !p.eliminated).map((p) => ({ id: p.id, name: p.name })), { id: "host", name: t("campaign.host") }].filter((p) => p.id !== me);
  const [title, setTitle] = useState("");
  const [at, setAt] = useState("");
  const [invitees, setInvitees] = useState<string[]>([]);
  const [battleId, setBattleId] = useState<string | undefined>();
  useEffect(() => {
    if (!draft) return;
    setTitle(draft.title);
    setInvitees(draft.invitees.filter((x) => x !== me));
    setBattleId(draft.battleId);
    onDraftUsed();
  }, [draft, me, onDraftUsed]);
  const list = [...view.appointments].sort((a, b) => a.at.localeCompare(b.at));
  const create = () => {
    send({ type: "proposeAppointment", title, at: toIso(at), invitees, ...(battleId ? { battleId } : {}) });
    setTitle("");
    setAt("");
    setInvitees([]);
    setBattleId(undefined);
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="wf-panel" aria-label={t("realm.calendar.new")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3 className="wf-title" style={{ fontSize: 17, margin: 0 }}>{t("realm.calendar.new")}</h3>
        <input className="wf-input" value={title} maxLength={100} aria-label={t("realm.calendar.title")} placeholder={t("realm.calendar.title")} onChange={(e) => setTitle(e.target.value)} />
        <input className="wf-input" type="datetime-local" value={at} aria-label={t("realm.calendar.when")} onChange={(e) => setAt(e.target.value)} />
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", gap: 10, flexWrap: "wrap" }}>
          <legend className="wf-muted" style={{ fontSize: 14 }}>{t("realm.calendar.invite")}</legend>
          {people.map((p) => (
            <label key={p.id} style={{ display: "flex", gap: 4, alignItems: "center" }}>
              <input type="checkbox" checked={invitees.includes(p.id)} onChange={(e) => setInvitees(e.target.checked ? [...invitees, p.id] : invitees.filter((x) => x !== p.id))} />
              {p.name}
            </label>
          ))}
        </fieldset>
        <Button variant="primary" disabled={busy || !title.trim() || !toIso(at) || invitees.length === 0} onClick={create}>
          {t("realm.calendar.propose")}
        </Button>
      </section>
      {list.length === 0 && <p className="wf-muted">{t("realm.calendar.none")}</p>}
      {list.map((a) => (
        <AppointmentCard key={a.id} a={a} me={me} view={view} busy={busy} send={send} />
      ))}
    </div>
  );
}

function AppointmentCard({ a, me, view, busy, send }: { a: Appointment; me: string; view: PlayerView; busy: boolean; send(cmd: SocialCommand): void }) {
  const { t, i18n } = useTranslation();
  const [counter, setCounter] = useState<string | null>(null);
  const answers = Object.entries(a.responses);
  const declined = answers.filter(([, r]) => r === "declined").map(([who]) => speakerName(view, t, who));
  const allAccepted = answers.every(([, r]) => r === "accepted");
  const status = declined.length > 0 ? "declined" : allAccepted ? "agreed" : "open";
  const invited = a.invitees.includes(me);
  const when = new Date(a.at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" });
  return (
    <article className={`wf-panel wf-appt wf-appt-${status}`} aria-label={a.title} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <strong>{a.title}</strong>
        <span className="wf-mono">{when}</span>
        <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 13 }}>{t("realm.calendar.by", { name: speakerName(view, t, a.createdBy) })}</span>
      </div>
      <span style={{ fontSize: 14 }}>
        {status === "declined" ? t("realm.calendar.declinedBy", { names: declined.join(", ") }) : status === "agreed" ? t("realm.calendar.agreed") : t("realm.calendar.waiting")}
      </span>
      <span className="wf-muted" style={{ fontSize: 13 }}>
        {answers.map(([who, r]) => `${speakerName(view, t, who)}: ${t(`realm.calendar.r_${r}`)}`).join(" · ")}
      </span>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {invited && (
          <>
            <Button disabled={busy || a.responses[me] === "accepted"} onClick={() => send({ type: "answerAppointment", appointmentId: a.id, answer: "accepted" })}>
              {t("realm.calendar.accept")}
            </Button>
            <Button disabled={busy || a.responses[me] === "declined"} onClick={() => send({ type: "answerAppointment", appointmentId: a.id, answer: "declined" })}>
              {t("realm.calendar.decline")}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setCounter(counter === null ? "" : null)}>
              {t("realm.calendar.counter")}
            </Button>
          </>
        )}
        {(a.createdBy === me || me === "host") && (
          <Button variant="ghost" disabled={busy} aria-label={t("realm.calendar.deleteNamed", { title: a.title })} onClick={() => send({ type: "deleteAppointment", appointmentId: a.id })}>
            {t("realm.calendar.delete")}
          </Button>
        )}
      </div>
      {counter !== null && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <input className="wf-input" type="datetime-local" value={counter} aria-label={t("realm.calendar.newTime")} onChange={(e) => setCounter(e.target.value)} />
          <Button variant="primary" disabled={busy || !toIso(counter)} onClick={() => send({ type: "counterAppointment", appointmentId: a.id, at: toIso(counter) })}>
            {t("realm.calendar.sendCounter")}
          </Button>
        </div>
      )}
    </article>
  );
}
