import type { TFunction } from "i18next";
import type { GameEvent, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { Localized } from "../state/localized.js";
import { fieldLabel } from "../map/field-label.js";
import { amountsText } from "./economy-text.js";

type Loc = (txt: Localized | undefined | null) => string;

/** Chronicle categories (spec §9.22 "Logs"). */
export type LogCategory = "economy" | "expansion" | "war" | "movement" | "construction" | "merchant" | "realm";

const CATEGORY: Record<string, LogCategory> = {
  harvest: "economy", starving: "economy", shipsOrdered: "economy", shipsBuilt: "economy", shipsTransferred: "movement", armyStarving: "war", convoyIntercepted: "war",
  capitalFounded: "expansion", operationStarted: "realm", operationDone: "realm", operationLost: "realm", supplyFailed: "economy", shipmentArrived: "economy", decreeIssued: "economy", decreeRevoked: "economy", decreePending: "economy", decreeLapsed: "economy", hostChangedResources: "economy",
  fieldClaimed: "expansion", fieldTakenOver: "expansion", fieldPlundered: "expansion", playerRemoved: "expansion",
  battle: "war", intermission: "war", battleResolved: "war", battleRetreat: "war", battleDisputed: "war", fateRolled: "war", forceLost: "war", unitDisbanded: "war", eliminated: "war", recruitDone: "war", mergeDone: "war",
  forcePushed: "movement", forceRetreated: "movement", moveBlocked: "movement",
  constructionDone: "construction", capitalUpgraded: "construction", buildingsLost: "construction", researchDone: "construction",
  merchant: "merchant", merchantPurchase: "merchant",
};
export const categoryOf = (e: GameEvent): LogCategory => CATEGORY[e.kind] ?? "realm";

/** One line for a chronicle entry, in the viewer's language. */
export function eventText(e: GameEvent, view: PlayerView, mode: ModeData, loc: Loc, t: TFunction): string {
  const d = e.data;
  const name = (id: unknown) => (id === "host" ? t("campaign.host") : view.players.find((p) => p.id === id)?.name ?? String(id ?? ""));
  const edict = (id: unknown) => loc(mode.edicts.interventions[String(id)]?.name ?? mode.edicts.rituals[String(id)]?.name ?? mode.edicts.decrees[String(id)]?.name) || String(id);
  const treaty = (k: unknown) => (k === "swap" ? t("realm.ev.swap") : k === "negotiations" ? t("realm.diplomacy.negotiations") : loc(mode.diplomacy.treaties[k as keyof ModeData["diplomacy"]["treaties"]]?.name) || String(k));
  const what =
    e.kind === "randomEvent" ? loc(mode.events.random.events[String(d.eventId)]?.name) :
    e.kind.startsWith("catastrophe") ? loc(mode.events.catastrophes[String(d.catastropheId)]?.name) :
    e.kind.startsWith("edict") ? edict(d.edictId) :
    e.kind.startsWith("decree") ? edict(d.decreeId) :
    e.kind === "embassyExtension" ? loc(mode.buildings.embassy?.extensions[String(d.extensionId)]?.name) || String(d.extensionId) :
    ["offerArrived", "offerAnswered", "treatyMade", "treatyCancelled", "treatyEnded"].includes(e.kind) ? treaty(d.kind) :
    String(d.name ?? d.title ?? "");
  const winners = Array.isArray(d.winners) ? (d.winners as string[]).map(name).join(" & ") : "";
  const params = {
    player: name(d.playerId ?? d.by ?? d.from),
    other: name(d.to ?? d.targetId),
    round: String(d.round ?? e.round),
    kind: e.kind,
    name: String(d.name ?? ""),
    n: String(d.battles ?? ""),
    what,
    text: String(d.text ?? ""),
    goods: d.resources && typeof d.resources === "object" ? amountsText(mode, loc, d.resources as Record<string, number>) : "",
    status: d.status ? t(`realm.quests.status_${String(d.status)}`) : d.accepted === true ? t("realm.ev.accepted") : d.accepted === false ? t("realm.ev.declined") : "",
    winners,
    team: String(d.team ?? "—"),
    // 0.10.0
    field: typeof d.fieldId === "string" ? fieldLabel(t, loc, mode, view.fields.find((f) => f.id === d.fieldId) ?? null) || String(d.fieldId) : "",
    operation: d.operationId ? loc(mode.operations[String(d.operationId)]?.name) || String(d.operationId) : "",
    count: Number(d.count ?? 0),
    by: Array.isArray(d.by) ? (d.by as string[]).map(name).join(" & ") : "",
  };
  const key =
    e.kind === "decreePending" ? `campaign.ev_decreePending_${d.on ? "on" : "off"}` :
    e.kind === "operationDone" ? `campaign.ev_operationDone_${d.success === false ? "failed" : "ok"}` :
    `campaign.ev_${e.kind}`;
  return t(t(key) !== key ? key : "campaign.ev_other", params);
}
