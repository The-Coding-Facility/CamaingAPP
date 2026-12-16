import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Command, HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { CopyButton } from "../components/CopyButton.js";
import { useLocalized } from "../state/localized.js";
import { fmt, signed } from "./economy-text.js";
import { eventText } from "./event-text.js";
import { MissionChoice } from "./MissionChoice.js";
import { fieldLabel as fieldName } from "../map/field-label.js";
import { modeHas } from "./mode-pages.js";
import { ApprovalsCard } from "./ApprovalsCard.js";
import { FactionCard } from "./FactionCard.js";

function Card({ title, children, labelled = false }: { title: string; children: ReactNode; labelled?: boolean }) {
  return (
    <section className="wf-panel" aria-label={labelled ? title : undefined} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>
        {title}
      </h3>
      {children}
    </section>
  );
}


/** Overview (spec §8): players, round, fields, readiness, resources with forecast, research levels, season and weather, map key. */
export function OverviewTab({ view, mode, canAct = false, busy = false, onCommand = () => undefined, onHostCommand }: { view: PlayerView; mode: ModeData; canAct?: boolean; busy?: boolean; onCommand?(cmd: Command): void; onHostCommand?(cmd: HostCommand): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me?.id ?? null;
  const counted = view.fields.filter((f) => f.ownerId !== null && f.ownerId !== "unknown" && (view.isHost || f.ownerId === me));
  const claimed = counted.length;
  const built = counted.filter((f) => f.stage === "built" || f.stage === "full").length;
  const full = counted.filter((f) => f.stage === "full").length;
  const active = view.players.filter((p) => !p.eliminated).length;
  const names = Object.fromEntries(view.players.map((p) => [p.id, p.name]));
  const season = mode.seasons.find((s) => s.id === view.season);
  const recent = [...view.log].reverse().slice(0, 8);

  return (
    <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
      <ApprovalsCard view={view} mode={mode} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} />
      <MissionChoice view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
      <FactionCard view={view} mode={mode} />
      <Card title={t("campaign.activePlayers")}>
        <p className="wf-title" style={{ fontSize: 28 }}>
          {active}/{view.players.length}
        </p>
      </Card>
      {view.battles.length > 0 && (
        <Card title={t("campaign.openBattles")}>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            {view.battles.map((b) => {
              const f = view.fields.find((x) => x.id === b.fieldId);
              return (
                <li key={b.id} style={{ fontSize: 14 }}>
                  ⚔ {fieldName(t, loc, mode, f)} · {b.playerIds.map((p) => names[p] ?? p).join(" / ")}
                  {b.info ? ` · ${t("battle.points", { n: b.info.totalPoints })}` : ""}
                  <span className="wf-muted"> · {t(`battle.status_${b.status}`)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <Card title={t("campaign.fieldsSummary")}>
        <p className="wf-title" style={{ fontSize: 28 }}>
          {claimed}/{built}/{full}
        </p>
      </Card>
      {view.me && view.me.morale !== null && mode.rules.morale && (
        <Card title={t("morale.title")} labelled>
          <p className="wf-title" style={{ fontSize: 28, color: view.me.morale > 0 ? "var(--wf-good)" : view.me.morale < 0 ? "var(--wf-bad)" : undefined }}>
            {signed(view.me.morale)}
          </p>
          <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
            {t("morale.record", { n: signed(view.me.moraleRecord ?? 0) })} · {t("morale.buildings", { n: signed(view.me.morale - (view.me.moraleRecord ?? 0)) })}
          </p>
          <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>{t("morale.advantage", { per: mode.rules.morale.advantagePer })}</p>
        </Card>
      )}
      <Card title={`${t("campaign.season")} · ${t("campaign.weather")}`}>
        <p style={{ margin: 0 }}>
          {loc(season?.name)} · {loc(mode.weather[view.weather.current]?.name)}
        </p>
        <p className="wf-muted" style={{ margin: 0, fontSize: 14 }}>
          {t("campaign.forecast")}: {loc(mode.weather[view.weather.next]?.name)}
        </p>
      </Card>
      {view.me && (
        <Card title={t("campaign.resources")}>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            {Object.entries(mode.resources)
              .filter(([id]) => id !== "population" && ((view.me!.resources[id] ?? 0) !== 0 || (view.me!.economy.perRound[id]?.net ?? 0) !== 0))
              .map(([id, r]) => {
                const net = view.me!.economy.perRound[id]?.net ?? 0;
                return (
                  <li key={id} aria-label={loc(r.name)} style={{ display: "grid", gridTemplateColumns: "1fr auto 64px", gap: 12, alignItems: "baseline" }}>
                    <span>{loc(r.name)}</span>
                    <span className="wf-mono">{fmt(view.me!.resources[id] ?? 0)}</span>
                    <span className="wf-mono" data-sign={net > 0 ? "positive" : net < 0 ? "negative" : "zero"} title={t("campaign.forecast")} style={{ textAlign: "right", fontSize: 13, color: net > 0 ? "var(--wf-good)" : net < 0 ? "var(--wf-bad)" : "var(--wf-text-3)" }}>
                      {net === 0 ? "·" : signed(net)}
                    </span>
                  </li>
                );
              })}
          </ul>
          {modeHas(mode, "population") && (
            <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
              {t("economy.population")} {t("economy.popOf", { total: view.me.economy.population.total, cap: view.me.economy.population.cap })}
            </p>
          )}
        </Card>
      )}
      <Card title={t("campaign.researchLevel")}>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          {view.players
            .filter((p) => p.researchDone !== null)
            .map((p) => (
              <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: p.color }} />
                <span style={{ flex: 1 }}>{p.name}</span>
                <span className="wf-mono" style={{ fontSize: 13 }}>
                  {t("campaign.researchCount", { n: p.researchDone })}
                </span>
              </li>
            ))}
        </ul>
      </Card>
      <Card title={t("campaign.readiness")}>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          {view.players.map((p) => (
            <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: p.color }} />
              <span style={{ flex: 1 }}>
                {p.name}
                {p.id === me ? ` (${t("campaign.you")})` : ""}
              </span>
              <span className="wf-mono" style={{ fontSize: 12, color: p.eliminated ? "var(--wf-text-3)" : p.ready ? "var(--wf-good)" : "var(--wf-warn)" }}>
                {p.eliminated ? t("campaign.eliminated") : p.ready ? t("campaign.ready") : t("campaign.waiting")}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={t("campaign.events")}>
        {recent.length === 0 ? (
          <p className="wf-muted" style={{ margin: 0 }}>
            {t("campaign.noEvents")}
          </p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {recent.map((e, i) => (
              <li key={i} style={{ fontSize: 14 }}>
                <span className="wf-mono" style={{ fontSize: 11, color: "var(--wf-text-3)" }}>
                  R{e.round}{" "}
                </span>
                {eventText(e, view, mode, loc, t)}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t("campaign.mapKey")}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <code className="wf-mono" style={{ fontSize: 12, wordBreak: "break-all", flex: 1 }}>
            {view.mapKey}
          </code>
          <CopyButton text={view.mapKey} />
        </div>
      </Card>
    </div>
  );
}
