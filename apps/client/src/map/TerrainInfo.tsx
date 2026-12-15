import type { ModeData } from "@warforge/modes";
import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { type Loc, resourceName } from "../campaign/economy-text.js";
import { useLocalized } from "../state/localized.js";

/** Terrain effects the app can name (the ids of terrain.yaml `effects`); others are left out. */
const KNOWN_EFFECTS = new Set(["farm_food_x2", "farm_food_x0_5", "mine_output_x2", "no_wood_cost", "no_planks_cost", "no_stone_cost", "build_cost_minus_25", "becomes_forest_when_full", "treasure_search", "recruit_time_minus_1"]);

/** 0.12.0: what a terrain does, one line each (slots, movement, claiming, battles, building, income, start). */
export function terrainLines(mode: ModeData, loc: Loc, t: TFunction, terrainId: string): string[] {
  const tr = mode.terrain[terrainId];
  if (!tr) return [];
  const lines: string[] = [];
  if (tr.slots + tr.bonusSlots === 0) lines.push(t("terrainInfo.noBuildings"));
  else lines.push(t("terrainInfo.slots", { count: tr.slots }) + (tr.bonusSlots > 0 ? ` + ${t("terrainInfo.bonus", { count: tr.bonusSlots })}` : ""));
  lines.push(t(tr.passable ? "terrainInfo.passable" : "terrainInfo.impassable"));
  lines.push(t(tr.claimable ? "terrainInfo.claimable" : "terrainInfo.notClaimable"));
  if (tr.slowIfNotOwned) lines.push(t("terrainInfo.slow", { n: mode.rules.move.slowTerrainSurcharge }));
  const sides = [
    tr.tacticalAdvantage.attacker ? t("terrainInfo.attacker", { n: tr.tacticalAdvantage.attacker }) : "",
    tr.tacticalAdvantage.defender ? t("terrainInfo.defender", { n: tr.tacticalAdvantage.defender }) : "",
  ].filter(Boolean);
  if (sides.length > 0) lines.push(t("terrainInfo.battle", { list: sides.join(", ") }));
  if (tr.buildTimeDelta > 0) lines.push(t("terrainInfo.slower", { count: tr.buildTimeDelta }));
  if (tr.buildTimeDelta < 0) lines.push(t("terrainInfo.faster", { count: -tr.buildTimeDelta }));
  if (tr.buildTimeMultiplier !== 1) lines.push(t("terrainInfo.multiplier", { n: tr.buildTimeMultiplier }));
  for (const [res, pct] of Object.entries(tr.outputBonusPct ?? {})) if (pct) lines.push(t("terrainInfo.output", { n: pct > 0 ? `+${pct}` : pct, res: resourceName(mode, loc, res) }));
  for (const effect of tr.effects) if (KNOWN_EFFECTS.has(effect)) lines.push(t(`terrainInfo.effect.${effect}`));
  for (const [season, into] of Object.entries(tr.seasonTransform ?? {})) {
    const s = mode.seasons.find((x) => x.id === season);
    lines.push(t("terrainInfo.turns", { season: s ? loc(s.name) : season, terrain: loc(mode.terrain[into]?.name) || into }));
  }
  if (tr.spawn.allowStart) lines.push(t("terrainInfo.start"));
  return lines;
}

/** The "i" next to a field's terrain: opens the list of what the terrain does. */
export function TerrainInfo({ mode, terrainId }: { mode: ModeData; terrainId: string }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [open, setOpen] = useState(false);
  const name = loc(mode.terrain[terrainId]?.name) || terrainId;
  const label = t("terrainInfo.about", { name });
  return (
    <>
      <button type="button" className="wf-info-toggle" aria-label={label} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        i
      </button>
      {open && (
        <ul aria-label={label} className="wf-muted" style={{ flexBasis: "100%", margin: 0, paddingLeft: 18, fontSize: 13, display: "flex", flexDirection: "column", gap: 2 }}>
          {terrainLines(mode, loc, t, terrainId).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </>
  );
}
