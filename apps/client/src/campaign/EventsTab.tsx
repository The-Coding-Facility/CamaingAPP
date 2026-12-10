import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";
import { eventText } from "./event-text.js";

/** Events (spec §9.22): everything this round that the viewer may see. */
export function EventsTab({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const now = view.log.filter((e) => e.round === view.round).reverse();
  return (
    <section className="wf-panel" aria-label={t("campaign.events_tab")}>
      <h3 className="wf-title" style={{ fontSize: 17, marginTop: 0 }}>{t("realm.events.title", { round: view.round })}</h3>
      {now.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("campaign.noEvents")}</p>}
      <ul aria-label={t("realm.events.list")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {now.map((e, i) => (
          <li key={i}>{eventText(e, view, mode, loc, t)}</li>
        ))}
      </ul>
    </section>
  );
}
