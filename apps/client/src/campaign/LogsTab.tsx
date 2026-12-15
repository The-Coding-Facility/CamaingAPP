import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";
import { resourceName } from "./economy-text.js";
import { categoryOf, eventText, type LogCategory } from "./event-text.js";

type Filter = "all" | LogCategory;
const FILTERS: Filter[] = ["all", "economy", "expansion", "war", "movement", "construction", "merchant", "realm"];
const CHART = [
  { res: "gold", color: "#d6a33a" },
  { res: "food", color: "#5fa84a" },
  { res: "research_points", color: "#5b8fd1" },
];

/** Logs (spec §9.22): the chronicle by round, filtered by kind; the economy log charts the realm's stores. */
export function LogsTab({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [filter, setFilter] = useState<Filter>("all");
  const entries = view.log.filter((e) => filter === "all" || categoryOf(e) === filter).reverse();
  // 0.11.0: only the mode's resources in the chart, and no merchant filter where there are no merchants.
  const chart = CHART.filter((c) => c.res in mode.resources);
  const filters = FILTERS.filter((f) => f !== "merchant" || mode.merchants.enabled);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="group" aria-label={t("realm.logs.filter")}>
        {filters.map((f) => (
          <button key={f} type="button" className={`wf-btn${filter === f ? " wf-btn-primary" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`realm.logs.f_${f}`)}
          </button>
        ))}
      </div>
      {filter === "economy" && view.me && view.me.history.length > 1 && (
        <section className="wf-panel" aria-label={t("realm.logs.chart")}>
          <HistoryChart points={view.me.history} lines={chart} />
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 13 }}>
            {chart.map((c) => (
              <span key={c.res} style={{ color: c.color }}>■ {resourceName(mode, loc, c.res)}</span>
            ))}
          </div>
        </section>
      )}
      <section className="wf-panel">
        {entries.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("realm.logs.empty")}</p>}
        <ul aria-label={t("realm.logs.list")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {entries.map((e, i) => (
            <li key={i} style={{ display: "flex", gap: 8 }}>
              <span className="wf-mono wf-muted" style={{ minWidth: 34 }}>{e.round}</span>
              <span>{eventText(e, view, mode, loc, t)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function HistoryChart({ points, lines }: { points: { round: number; resources: Record<string, number> }[]; lines: typeof CHART }) {
  const { t } = useTranslation();
  const w = 320;
  const h = 120;
  const rounds = points.map((p) => p.round);
  const minR = Math.min(...rounds);
  const maxR = Math.max(...rounds);
  const x = (r: number) => (maxR === minR ? w / 2 : ((r - minR) / (maxR - minR)) * (w - 10) + 5);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={t("realm.logs.chart")}>
      {lines.map((c) => {
        const vals = points.map((p) => p.resources[c.res] ?? 0);
        const max = Math.max(1, ...vals);
        const pts = points.map((p, i) => `${x(p.round)},${h - 6 - (vals[i]! / max) * (h - 12)}`).join(" ");
        return <polyline key={c.res} points={pts} fill="none" stroke={c.color} strokeWidth={2} />;
      })}
    </svg>
  );
}
