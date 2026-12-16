import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";
import { fmt } from "./economy-text.js";

/** 0.13.0: the viewer's faction on the overview — its type, its special resource and its abilities. */
export function FactionCard({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me;
  const faction = me ? mode.factions[me.factionId] : undefined;
  if (!me || !faction || faction.traits.length === 0) return null;
  const type = faction.type ? mode.factionTypes?.[faction.type] : undefined;
  return (
    <section className="wf-panel" aria-label={t("faction.title")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <p className="wf-kicker" style={{ margin: 0 }}>{t("faction.title")}</p>
      <h3 className="wf-title" style={{ margin: 0, fontSize: 20 }}>{loc(faction.name)}</h3>
      {type && (
        <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
          {t("faction.type", { type: loc(type.name) })}
        </p>
      )}
      {type?.text && <p style={{ margin: 0, fontSize: 13 }}>{loc(type.text)}</p>}
      {faction.resource && "faction_resource" in mode.resources && (
        <p className="wf-mono" style={{ margin: 0, fontSize: 13 }}>
          {loc(faction.resource)}: {fmt(me.resources.faction_resource ?? 0)}
        </p>
      )}
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, display: "flex", flexDirection: "column", gap: 3 }}>
        {faction.traits.map((x) => (
          <li key={x.id}>{loc(x.text)}</li>
        ))}
      </ul>
    </section>
  );
}
