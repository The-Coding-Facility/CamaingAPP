import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";

/** End of the campaign (spec §9.24) or a fallen realm watching as a spectator. */
export function VictoryBanner({ view }: { view: PlayerView }) {
  const { t } = useTranslation();
  const me = view.me ? view.players.find((p) => p.id === view.me!.id) : undefined;
  if (view.phase === "ended") {
    const names = view.winners.map((id) => view.players.find((p) => p.id === id)?.name ?? id);
    return (
      <section className="wf-panel wf-victory" role="status" style={{ textAlign: "center", marginBottom: 10 }}>
        <p className="wf-title" style={{ margin: 0, fontSize: 20 }}>
          {names.length === 0 ? t("realm.victory.ended") : t(names.length === 1 ? "realm.victory.won" : "realm.victory.wonTogether", { names: names.join(" & ") })}
        </p>
      </section>
    );
  }
  if (me?.eliminated)
    return (
      <section className="wf-panel" role="status" style={{ marginBottom: 10 }}>
        <p style={{ margin: 0 }}>{t("realm.victory.spectator")}</p>
      </section>
    );
  return null;
}
