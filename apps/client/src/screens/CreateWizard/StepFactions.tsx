import { useState } from "react";
import { useTranslation } from "react-i18next";
import { parseFactionConfigFile } from "@warforge/shared";
import { UploadField } from "../../campaign/price-list-ui.js";
import { Button } from "../../components/Button.js";
import { useLocalized } from "../../state/localized.js";
import type { StepProps } from "./steps.js";

/**
 * 0.12.0 wizard step (modes with faction types): a new faction configuration, or one loaded from a file saved
 * earlier (its factions and its price list).
 */
export function StepFactionConfig({ s, set }: StepProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("factions.configHint")}</p>
      <div role="radiogroup" aria-label={t("wizard.factionConfig")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {(["new", "load"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={s.factionSetup === k} className={s.factionSetup === k ? "wf-btn wf-btn-primary" : "wf-btn"} style={{ flex: 1 }} onClick={() => set({ factionSetup: k })}>
            {t(`factions.setup_${k}`)}
          </button>
        ))}
      </div>
      {s.factionSetup === "load" && (
        <>
          <UploadField
            label={t("factions.file")}
            accept=".json,application/json"
            onText={(text) => {
              const res = parseFactionConfigFile(text);
              if (!res.ok) {
                setError(res.error);
                set({ factionFile: null });
                return;
              }
              setError(null);
              set({
                factionFile: "loaded",
                factions: res.factions,
                ...(res.priceList ? { priceList: res.priceList, priceListKind: "custom" as const } : {}),
              });
            }}
          />
          {s.factionFile && (
            <p style={{ margin: 0, color: "var(--wf-good)" }}>
              {t("factions.loaded", { count: s.factions.length })}
              {s.priceList ? ` · ${t("factions.loadedList", { count: s.priceList.items.length })}` : ""}
            </p>
          )}
          {error && <p className="wf-error">{t(`factions.fileError.${error === "This is not a faction configuration file." ? "notConfig" : "damaged"}`, { defaultValue: error })}</p>}
        </>
      )}
    </div>
  );
}

/** 0.12.0 wizard step: create factions (name + faction type). Without created factions the mode's factions stay. */
export function StepFactionCreator({ s, set, errors, mode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const types = mode?.factionTypes ?? [];
  const update = (i: number, patch: Partial<(typeof s.factions)[number]>) => set({ factions: s.factions.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const problems = (["factionCount", "factionNames", "factionSame"] as const).flatMap((k) => (errors[k] ? [t(errors[k]!.key, errors[k]!.params ?? {})] : []));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{t("factions.creatorHint")}</p>
      {s.factions.map((f, i) => {
        const type = types.find((x) => x.id === f.typeId);
        return (
          <div key={i} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: 2, minWidth: 160 }}>
                <span className="wf-label">{t("factions.name")}</span>
                <input className="wf-input" aria-label={t("factions.nameOf", { n: i + 1 })} value={f.name} maxLength={40} onChange={(e) => update(i, { name: e.target.value })} />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 140 }}>
                <span className="wf-label">{t("factions.type")}</span>
                <select className="wf-input" aria-label={t("factions.typeOf", { n: i + 1 })} value={f.typeId} onChange={(e) => update(i, { typeId: e.target.value })}>
                  {types.map((x) => (
                    <option key={x.id} value={x.id}>
                      {loc(x.name)}
                    </option>
                  ))}
                </select>
              </label>
              <Button aria-label={t("factions.remove", { n: i + 1 })} onClick={() => set({ factions: s.factions.filter((_, j) => j !== i) })}>
                ×
              </Button>
            </div>
            {type && (
              <>
                {type.text && <p style={{ margin: 0, fontSize: 13 }}>{loc(type.text)}</p>}
                <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("factions.typeBrings", { resource: loc(type.resource), research: type.research.length, abilities: type.abilities.length })}
                </p>
                <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>{t("factions.typeAbilities", { list: type.abilities.map((a) => loc(a)).join(" · ") })}</p>
              </>
            )}
          </div>
        );
      })}
      {s.factions.length < 12 && types.length > 0 && <Button onClick={() => set({ factions: [...s.factions, { name: "", typeId: types[0]!.id }] })}>{t("factions.add")}</Button>}
      {problems.map((p) => (
        <p key={p} className="wf-error">
          {p}
        </p>
      ))}
    </div>
  );
}
