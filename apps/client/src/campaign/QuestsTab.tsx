import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Command, HostCommand, PlayerView, Quest, QuestInput } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { amountsText, resourceName } from "./economy-text.js";
import { MissionChoice, MissionsOverview } from "./MissionChoice.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct?: boolean;
  busy: boolean;
  onCommand?(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
}

/** Quests (spec §9.21): the host writes them; players see theirs and the public ones. Empty fields stay hidden. */
export function QuestsTab({ view, mode, canAct = false, busy, onCommand = () => undefined, onHostCommand }: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Quest | null>(null);
  const quests = [...view.quests].sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <MissionChoice view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
      <MissionsOverview view={view} mode={mode} />
      {view.isHost && <QuestForm key={editing?.id ?? "new"} view={view} mode={mode} busy={busy} quest={editing} onSave={(quest) => { onHostCommand({ type: "saveQuest", quest }); setEditing(null); }} />}
      {quests.length === 0 && <p className="wf-muted">{t("realm.quests.none")}</p>}
      {quests.map((q) => (
        <QuestCard key={q.id} q={q} view={view} mode={mode} busy={busy} onEdit={() => setEditing(q)} onResolve={(status) => onHostCommand({ type: "resolveQuest", questId: q.id, status })} />
      ))}
    </div>
  );
}

function QuestCard({ q, view, mode, busy, onEdit, onResolve }: { q: Quest; view: PlayerView; mode: ModeData; busy: boolean; onEdit(): void; onResolve(s: "done" | "failed"): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const names = (ids: string[]) => ids.map((id) => view.players.find((p) => p.id === id)?.name ?? id).join(", ");
  const row = (label: string, value: string) =>
    value ? (
      <p style={{ margin: 0 }}>
        <span className="wf-muted">{label}: </span>
        {value}
      </p>
    ) : null;
  // A start mission shows the mode's texts in the reader's language.
  const mission = q.missionId ? mode.missions[q.missionId] : undefined;
  const name = mission ? loc(mission.name) : q.name;
  const story = mission ? loc(mission.story) : q.story;
  const objective = mission ? loc(mission.objective) : q.objective;
  return (
    <article className="wf-panel" aria-label={name} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
        <strong style={{ fontFamily: "var(--wf-font-display)" }}>{name}</strong>
        {mission && <span className="wf-tag">{t("missions.badge")}</span>}
        <span className="wf-kicker" style={{ marginLeft: "auto" }}>{t(`realm.quests.status_${q.status}`)}</span>
      </div>
      {story && <p style={{ margin: 0, fontStyle: "italic" }}>{story}</p>}
      {objective && <p style={{ margin: 0 }}>{objective}</p>}
      {row(t("realm.quests.reward"), amountsText(mode, loc, q.reward))}
      {row(t("realm.quests.penalty"), amountsText(mode, loc, q.penalty))}
      {row(t("realm.quests.participants"), names(q.participants))}
      {q.deadlineRound !== null && row(t("realm.quests.deadline"), t("realm.quests.untilRound", { round: q.deadlineRound }))}
      {view.isHost && q.status === "open" && (
        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
          <Button variant="ghost" disabled={busy} onClick={onEdit}>{t("realm.quests.edit")}</Button>
          <Button disabled={busy} onClick={() => onResolve("failed")}>{t("realm.quests.markFailed")}</Button>
          <Button variant="primary" disabled={busy} onClick={() => onResolve("done")}>{t("realm.quests.markDone")}</Button>
        </div>
      )}
    </article>
  );
}

function QuestForm({ view, mode, busy, quest, onSave }: { view: PlayerView; mode: ModeData; busy: boolean; quest: Quest | null; onSave(q: QuestInput): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const first = (rec: Record<string, number> | undefined) => Object.entries(rec ?? {})[0] ?? ["gold", 0];
  const [name, setName] = useState(quest?.name ?? "");
  const [story, setStory] = useState(quest?.story ?? "");
  const [objective, setObjective] = useState(quest?.objective ?? "");
  const [rewardRes, setRewardRes] = useState(first(quest?.reward)[0]);
  const [reward, setReward] = useState(String(first(quest?.reward)[1] || ""));
  const [penaltyRes, setPenaltyRes] = useState(first(quest?.penalty)[0]);
  const [penalty, setPenalty] = useState(String(first(quest?.penalty)[1] || ""));
  const [participants, setParticipants] = useState<string[]>(quest?.participants ?? []);
  const [onlyThem, setOnlyThem] = useState(quest ? quest.visibleTo !== "all" : false);
  const [deadline, setDeadline] = useState(quest?.deadlineRound ? String(quest.deadlineRound) : "");
  const [now, setNow] = useState(true);
  const amount = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const goods = (res: string, v: string): Record<string, number> => (amount(v) > 0 ? { [res]: amount(v) } : {});
  const resources = Object.keys(mode.resources);
  const resSelect = (value: string, set: (v: string) => void, label: string) => (
    <select className="wf-input" value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
      {resources.map((r) => (
        <option key={r} value={r}>{resourceName(mode, loc, r)}</option>
      ))}
    </select>
  );
  const save = () =>
    onSave({
      ...(quest ? { id: quest.id } : {}),
      name: name.trim(),
      story: story.trim(),
      objective: objective.trim(),
      reward: goods(rewardRes, reward),
      penalty: goods(penaltyRes, penalty),
      participants,
      visibleTo: onlyThem ? participants : "all",
      deadlineRound: deadline ? Math.max(1, Math.floor(Number(deadline))) : null,
      immediately: now,
    });
  return (
    <section className="wf-panel" aria-label={t(quest ? "realm.quests.editTitle" : "realm.quests.newTitle")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3 className="wf-title" style={{ fontSize: 17, margin: 0 }}>{t(quest ? "realm.quests.editTitle" : "realm.quests.newTitle")}</h3>
      <input className="wf-input" aria-label={t("realm.quests.name")} placeholder={t("realm.quests.name")} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
      <textarea className="wf-input" rows={3} aria-label={t("realm.quests.story")} placeholder={t("realm.quests.story")} maxLength={4000} value={story} onChange={(e) => setStory(e.target.value)} />
      <input className="wf-input" aria-label={t("realm.quests.objective")} placeholder={t("realm.quests.objective")} maxLength={1000} value={objective} onChange={(e) => setObjective(e.target.value)} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span className="wf-muted">{t("realm.quests.reward")}</span>
        <input className="wf-input" type="number" min={0} style={{ width: 100 }} aria-label={t("realm.quests.rewardAmount")} value={reward} onChange={(e) => setReward(e.target.value)} />
        {resSelect(rewardRes, setRewardRes, t("realm.quests.rewardWhat"))}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span className="wf-muted">{t("realm.quests.penalty")}</span>
        <input className="wf-input" type="number" min={0} style={{ width: 100 }} aria-label={t("realm.quests.penaltyAmount")} value={penalty} onChange={(e) => setPenalty(e.target.value)} />
        {resSelect(penaltyRes, setPenaltyRes, t("realm.quests.penaltyWhat"))}
      </div>
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <legend className="wf-muted" style={{ fontSize: 14 }}>{t("realm.quests.participants")}</legend>
        {view.players.map((p) => (
          <label key={p.id} style={{ display: "flex", gap: 4, alignItems: "center" }}>
            <input type="checkbox" checked={participants.includes(p.id)} onChange={(e) => setParticipants(e.target.checked ? [...participants, p.id] : participants.filter((x) => x !== p.id))} />
            {p.name}
          </label>
        ))}
      </fieldset>
      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input type="checkbox" checked={onlyThem} onChange={(e) => setOnlyThem(e.target.checked)} />
        {t("realm.quests.onlyParticipants")}
      </label>
      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <span className="wf-muted">{t("realm.quests.lastRound")}</span>
        <input className="wf-input" type="number" min={view.round} style={{ width: 100 }} aria-label={t("realm.quests.lastRound")} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </label>
      <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} />
        {t("realm.quests.immediately")}
      </label>
      <Button variant="primary" disabled={busy || !name.trim()} onClick={save}>{t("realm.quests.save")}</Button>
    </section>
  );
}
