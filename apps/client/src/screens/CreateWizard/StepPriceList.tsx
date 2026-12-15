import { useState } from "react";
import { useTranslation } from "react-i18next";
import { parsePriceList, priceListTemplate, writeFactionConfigFile, type PriceListStyle } from "@warforge/shared";
import { DownloadLink, UploadField, listSummary } from "../../campaign/price-list-ui.js";
import { Toggle } from "../../components/Toggle.js";
import type { StepProps } from "./steps.js";

/**
 * 0.12.0 wizard step: the price list. Standard columns or own ones (two questions), the template to download, and
 * the filled list to upload; mistakes name their line.
 */
export function StepPriceList({ s, set, mode }: StepProps) {
  const { t } = useTranslation();
  const [errors, setErrors] = useState<{ line: number; message: string }[]>([]);
  const style: PriceListStyle = s.priceListKind === "custom" ? { kind: "custom", factions: s.priceListFactions, keywords: s.priceListKeywords } : { kind: "standard" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("priceList.wizardHint")}</p>
      <div role="radiogroup" aria-label={t("priceList.title")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["none", "standard", "custom"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={s.priceListKind === k} className={s.priceListKind === k ? "wf-btn wf-btn-primary" : "wf-btn"} style={{ flex: 1 }} onClick={() => set({ priceListKind: k })}>
            {t(`priceList.kind_${k}`)}
          </button>
        ))}
      </div>
      {s.priceListKind === "custom" && (
        <div>
          <Toggle label={t("priceList.factionColumn")} hint={t("priceList.factionColumnHint")} checked={s.priceListFactions} onChange={(v) => set({ priceListFactions: v })} />
          <Toggle label={t("priceList.keywordSection")} hint={t("priceList.keywordSectionHint")} checked={s.priceListKeywords} onChange={(v) => set({ priceListKeywords: v })} />
        </div>
      )}
      {s.priceListKind !== "none" && (
        <>
          <DownloadLink text={priceListTemplate(style)} file="price-list.txt" label={t("priceList.download")} />
          <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>{t("priceList.fileHint")}</p>
          <UploadField
            label={t("priceList.upload")}
            onText={(text) => {
              const res = parsePriceList(text);
              if (res.ok) {
                setErrors([]);
                set({ priceList: res.list });
              } else {
                setErrors(res.errors);
                set({ priceList: null });
              }
            }}
          />
          {s.priceList && <p style={{ margin: 0, color: "var(--wf-good)" }}>{listSummary(t, s.priceList)}</p>}
          {errors.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, color: "var(--wf-bad)", fontSize: 13 }}>
              {errors.slice(0, 10).map((e) => (
                <li key={`${e.line}-${e.message}`}>{t("priceList.errorLine", { line: e.line, message: e.message })}</li>
              ))}
            </ul>
          )}
        </>
      )}
      {/* 0.12.0: factions and price list in one file, to load in a later campaign. */}
      {(mode?.factionTypes?.length ?? 0) > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
          <DownloadLink text={writeFactionConfigFile(s.factions.map((f) => ({ name: f.name.trim(), typeId: f.typeId })), s.priceListKind !== "none" ? s.priceList : null)} file="faction-configuration.json" label={t("factions.save")} />
          <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>{t("factions.saveHint")}</p>
        </div>
      )}
    </div>
  );
}
