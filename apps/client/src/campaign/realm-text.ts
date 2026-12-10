import type { TFunction } from "i18next";
import type { ModeData } from "@warforge/modes";
import type { PlayerView } from "@warforge/engine";
import type { Localized } from "../state/localized.js";
import { fmt, resourceName } from "./economy-text.js";

type Loc = (txt: Localized | undefined | null) => string;

/** Name of a resource, AP, population or the realm's own faction resource. */
export function costName(mode: ModeData, loc: Loc, t: TFunction, view: PlayerView, res: string): string {
  if (res === "ap") return t("campaign.ap");
  if (res === "faction_resource") {
    const faction = view.me ? mode.factions[view.me.factionId] : undefined;
    return loc(faction?.resource) || resourceName(mode, loc, res);
  }
  return resourceName(mode, loc, res);
}

/** "200 Gold · 1 AP". */
export function costText(mode: ModeData, loc: Loc, t: TFunction, view: PlayerView, cost: Record<string, number>): string {
  return Object.entries(cost)
    .filter(([, v]) => v !== 0)
    .map(([res, v]) => `${fmt(v)} ${costName(mode, loc, t, view, res)}`)
    .join(" · ");
}

/** Readable reason a rule blocks an action (rule error codes, NOT_ENOUGH_<RESOURCE>). */
export function blockerText(mode: ModeData, loc: Loc, t: TFunction, view: PlayerView, code: string): string {
  const missing = /^NOT_ENOUGH_(.+)$/.exec(code);
  if (missing && missing[1] !== "AP") return t("realm.notEnough", { what: costName(mode, loc, t, view, missing[1]!.toLowerCase()) });
  const key = `rules.${code}`;
  return t(key) !== key ? t(key) : code;
}

/** Display name of a player id (or the host). */
export function speakerName(view: PlayerView, t: TFunction, who: string | null | undefined): string {
  if (!who) return "";
  if (who === "host") return t("campaign.host");
  return view.players.find((p) => p.id === who)?.name ?? who;
}
