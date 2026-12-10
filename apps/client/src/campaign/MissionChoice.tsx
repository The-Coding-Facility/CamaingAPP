import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Command, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { useLocalized } from "../state/localized.js";
import { amountsText } from "./economy-text.js";

/** Start missions on offer: the player picks one secretly (spec §9.21). Hidden once chosen. */
export function MissionChoice({ view, mode, canAct, busy, onCommand }: { view: PlayerView; mode: ModeData; canAct: boolean; busy: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [asking, setAsking] = useState<string | null>(null);
  const offers = view.me?.missionOffers ?? null;
  if (!offers || offers.length === 0) return null;
  return (
    <section className="wf-panel wf-missions" aria-label={t("missions.choose")} style={{ display: "flex", flexDirection: "column", gap: 10, gridColumn: "1 / -1", borderColor: "var(--wf-accent)" }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("missions.choose")}</h3>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("missions.chooseHint")}</p>
      <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {offers.map((id) => {
          const m = mode.missions[id];
          if (!m) return null;
          const name = loc(m.name);
          return (
            <article key={id} aria-label={name} className="wf-path-card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <strong style={{ fontSize: 16 }}>{name}</strong>
              <p style={{ margin: 0, fontStyle: "italic" }}>{loc(m.story)}</p>
              <p style={{ margin: 0 }}>{loc(m.objective)}</p>
              <MissionTerms mode={mode} reward={m.reward} penalty={m.penalty} deadlineRounds={m.deadlineRounds} />
              {canAct && (
                <Button variant="primary" disabled={busy} onClick={() => setAsking(id)}>
                  {t("missions.pick", { name })}
                </Button>
              )}
            </article>
          );
        })}
      </div>
      <ConfirmDialog
        open={!!asking}
        title={t("missions.choose")}
        text={t("missions.confirm", { name: asking ? loc(mode.missions[asking]?.name) : "" })}
        confirmLabel={t("research.choose")}
        onCancel={() => setAsking(null)}
        onConfirm={() => {
          if (asking) onCommand({ type: "chooseMission", missionId: asking });
          setAsking(null);
        }}
      />
    </section>
  );
}

function MissionTerms({ mode, reward, penalty, deadlineRounds }: { mode: ModeData; reward: Record<string, number>; penalty: Record<string, number>; deadlineRounds: number | null }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const r = amountsText(mode, loc, reward);
  const p = amountsText(mode, loc, penalty);
  return (
    <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
      {[r && `${t("realm.quests.reward")}: ${r}`, p && `${t("realm.quests.penalty")}: ${p}`, deadlineRounds ? t("missions.rounds", { count: deadlineRounds }) : t("missions.noLimit")].filter(Boolean).join(" · ")}
    </p>
  );
}

/** Host: who has picked which mission. */
export function MissionsOverview({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const missions = view.missions;
  if (!view.isHost || !missions || Object.keys(missions.offers).length === 0) return null;
  return (
    <section className="wf-panel" aria-label={t("missions.title")} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("missions.title")}</h3>
      {view.players
        .filter((p) => missions.offers[p.id])
        .map((p) => {
          const chosen = missions.chosen[p.id];
          return (
            <p key={p.id} style={{ margin: 0 }}>
              {`${p.name}: ${chosen ? loc(mode.missions[chosen]?.name) || chosen : t("missions.stillChoosing")}`}
            </p>
          );
        })}
    </section>
  );
}
