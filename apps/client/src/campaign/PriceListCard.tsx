import { useTranslation } from "react-i18next";
import type { HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { parsePriceList, writePriceList } from "@warforge/shared";
import { useState } from "react";
import { useLocalized } from "../state/localized.js";
import { goldWord } from "./economy-text.js";
import { DownloadLink, UploadField, itemDetails, listSummary, myItems } from "./price-list-ui.js";

/** 0.12.0: the price list on the armies page — the items the viewer may buy, and the keywords. */
export function PriceListCard({ view, mode }: { view: PlayerView; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  if (!view.priceList) return null;
  const gold = goldWord(mode, loc) ?? t("approvals.gold");
  const items = myItems(view, mode);
  return (
    <section className="wf-panel" aria-label={t("priceList.title")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("priceList.title")}</h3>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
        {items.map((i) => (
          <li key={i.id} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
            <strong>{i.name}</strong>
            {i.faction && <span className="wf-tag">{i.faction}</span>}
            <span className="wf-muted" style={{ fontSize: 12, flex: 1 }}>{itemDetails(i)}</span>
            <span className="wf-mono">
              {i.cost} {gold}
            </span>
          </li>
        ))}
      </ul>
      {view.priceList.keywords.length > 0 && (
        <dl style={{ margin: 0, fontSize: 12, display: "grid", gridTemplateColumns: "auto 1fr", gap: "2px 10px" }}>
          {view.priceList.keywords.map((k) => (
            <div key={k.name} style={{ display: "contents" }}>
              <dt style={{ fontWeight: 600 }}>{k.name}</dt>
              <dd className="wf-muted" style={{ margin: 0 }}>{k.description}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/** 0.12.0: the host's price list section in the campaign settings — download it, upload a new one. */
export function PriceListSettings({ view, busy, onHostCommand }: { view: PlayerView; busy: boolean; onHostCommand(cmd: HostCommand): void }) {
  const { t } = useTranslation();
  const [errors, setErrors] = useState<{ line: number; message: string }[]>([]);
  const [sent, setSent] = useState(false);
  return (
    <section className="wf-panel" aria-label={t("priceList.title")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("priceList.title")}</h3>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{view.priceList ? listSummary(t, view.priceList) : t("priceList.noneYet")}</p>
      {view.priceList && <DownloadLink text={writePriceList(view.priceList)} file="price-list.txt" label={t("priceList.downloadCurrent")} />}
      <UploadField
        label={t("priceList.uploadNew")}
        onText={(text) => {
          const res = parsePriceList(text);
          if (!res.ok) {
            setErrors(res.errors);
            return;
          }
          setErrors([]);
          if (!busy) {
            onHostCommand({ type: "setPriceList", list: res.list });
            setSent(true);
          }
        }}
      />
      {(sent || view.pendingPriceList) && <p style={{ margin: 0, fontSize: 13, color: "var(--wf-info)" }}>{t("priceList.pending")}</p>}
      {errors.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: 18, color: "var(--wf-bad)", fontSize: 13 }}>
          {errors.slice(0, 10).map((e) => (
            <li key={`${e.line}-${e.message}`}>{t("priceList.errorLine", { line: e.line, message: e.message })}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
