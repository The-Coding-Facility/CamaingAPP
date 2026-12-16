import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { itemsForFaction, type PriceItem, type PriceList } from "@warforge/shared";
import { Button } from "../components/Button.js";

/** 0.12.0: picked items by item id → count. */
export type Picks = Record<string, number>;

/** The items the viewer's faction may buy (the host: all). */
export function myItems(view: PlayerView, mode: ModeData): PriceItem[] {
  if (!view.priceList) return [];
  if (!view.me) return view.priceList.items;
  // 0.13.0: a faction that may buy every faction's items.
  if ((view.me.bonuses?.anyFactionItems ?? 0) > 0) return view.priceList.items;
  const factionId = view.players.find((p) => p.id === view.me!.id)?.factionId ?? "";
  const f = mode.factions[factionId];
  return itemsForFaction(view.priceList, { id: factionId, names: f ? [f.name.en, f.name.de] : [] });
}

export const picksCost = (items: PriceItem[], picks: Picks): number => items.reduce((sum, i) => sum + i.cost * (picks[i.id] ?? 0), 0);
export const picksList = (picks: Picks) => Object.entries(picks).filter(([, n]) => n > 0).map(([itemId, count]) => ({ itemId, count }));

/** One line of details: own columns and keywords. */
export const itemDetails = (i: PriceItem) => [...Object.entries(i.values).map(([k, v]) => `${k} ${v}`), ...i.keywords].join(" · ");

/** Equipment from the price list with a count each (shown only when the campaign has a list). */
export function ItemPicker({ items, picks, gold, onChange }: { items: PriceItem[]; picks: Picks; gold: string; onChange(p: Picks): void }) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  const set = (id: string, n: number) => onChange({ ...picks, [id]: Math.max(0, Math.min(99, n)) });
  return (
    <section aria-label={t("priceList.pick")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <p className="wf-label" style={{ margin: 0 }}>{t("priceList.pick")}</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4, maxHeight: 260, overflowY: "auto" }}>
        {items.map((i) => {
          const n = picks[i.id] ?? 0;
          return (
            <li key={i.id} aria-label={i.name} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                <strong>{i.name}</strong>
                {itemDetails(i) && <span className="wf-muted" style={{ fontSize: 12 }}>{itemDetails(i)}</span>}
              </span>
              <span className="wf-mono" style={{ fontSize: 12 }}>
                {i.cost} {gold}
              </span>
              <Button variant="ghost" style={{ minHeight: 30, padding: "0 10px" }} aria-label={t("priceList.less", { name: i.name })} disabled={n === 0} onClick={() => set(i.id, n - 1)}>
                −
              </Button>
              <span className="wf-mono" aria-label={t("priceList.count", { name: i.name })} style={{ minWidth: 18, textAlign: "center" }}>
                {n}
              </span>
              <Button variant="ghost" style={{ minHeight: 30, padding: "0 10px" }} aria-label={t("priceList.more", { name: i.name })} onClick={() => set(i.id, n + 1)}>
                +
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A link that saves `text` as a text file. */
export function DownloadLink({ text, file, label }: { text: string; file: string; label: string }) {
  return (
    <a className="wf-btn" download={file} href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
      {label}
    </a>
  );
}

/** A file field that hands over the chosen file's text. */
export function UploadField({ label, accept = ".txt,.csv,text/plain", onText }: { label: string; accept?: string; onText(text: string): void }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <span className="wf-label">{label}</span>
      <input
        type="file"
        accept={accept}
        className="wf-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void file.text().then(onText);
          e.target.value = "";
        }}
      />
    </label>
  );
}

/** "12 items · 3 keywords" */
export function listSummary(t: TFunction, list: PriceList): string {
  return `${t("priceList.items", { count: list.items.length })} · ${t("priceList.keywords", { count: list.keywords.length })}`;
}
