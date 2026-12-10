import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";
import { AnimatedNumber } from "../components/AnimatedNumber.js";

/** Round · season, weather → forecast, AP pips and the resource strip. */
export function StatusStrip({ view, mode, maxAp }: { view: PlayerView; mode: ModeData; maxAp: number }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const season = mode.seasons.find((s) => s.id === view.season);
  const now = mode.weather[view.weather.current];
  const next = mode.weather[view.weather.next];
  const me = view.me;
  const chip = { display: "inline-flex", alignItems: "center", minHeight: 28, padding: "0 10px", border: "1px solid var(--wf-line-soft)", fontSize: 12 } as const;
  const resources = me ? Object.entries(mode.resources).filter(([id]) => (me.resources[id] ?? 0) !== 0 || id === "gold" || id === "prestige") : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 10 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
        <span className="wf-mono" style={{ ...chip, color: "var(--wf-info)" }}>
          {t("campaign.round", { n: view.round })} · {loc(season?.name)}
        </span>
        <span className="wf-mono" style={{ ...chip, color: "var(--wf-info)" }} title={t("campaign.forecast")}>
          {t("campaign.weatherForecast", { now: loc(now?.name), next: loc(next?.name) })}
        </span>
        {me && (
          <span role="img" aria-label={t("campaign.apAria", { ap: me.ap, max: maxAp })} style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 3 }}>
            {Array.from({ length: Math.max(maxAp, me.ap) }, (_, i) => (
              <span key={i} style={{ width: 10, height: 14, background: i < me.ap ? "var(--wf-accent)" : "transparent", border: "1px solid var(--wf-accent)", transform: "skewX(-12deg)", transition: "background .3s" }} />
            ))}
            <span className="wf-mono" style={{ fontSize: 11, color: "var(--wf-accent)", marginLeft: 4 }}>
              {me.ap} {t("campaign.ap")}
            </span>
          </span>
        )}
      </div>
      {resources.length > 0 && (
        <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 2 }}>
          {resources.map(([id, r]) => (
            <span key={id} style={{ flex: "none", display: "flex", flexDirection: "column", gap: 1, padding: "5px 10px", minWidth: 60, background: "var(--wf-surface)", borderLeft: "2px solid var(--wf-accent)" }}>
              <span className="wf-mono" style={{ fontSize: 9, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--wf-text-3)" }}>
                {loc(r.name)}
              </span>
              <span className="wf-mono" style={{ fontSize: 14, fontWeight: 600 }}>
                <AnimatedNumber value={me!.resources[id] ?? 0} />
              </span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
