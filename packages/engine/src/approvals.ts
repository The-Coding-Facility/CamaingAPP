import { priceOf, type ItemPick } from "./price-list.js";
import type { ModeData } from "@warforge/modes";
import { newId } from "./army.js";
import { RuleError } from "./errors.js";
import type { ForceId, GameEvent, GameState, Gear, PlayerId, PurchaseRequest } from "./types.js";

/**
 * 0.12.0: purchase approval. With `settings.purchaseApproval.enabled`, recruits and soldier upgrades are paid at
 * once but wait for the host — or the deputy, a player the host chose — before they count; until then their realm
 * cannot press Ready. The deputy's own purchases are decided by the host or, in a campaign without host, by any
 * other player.
 */
export const approvalOn = (state: GameState): boolean => !!state.settings.purchaseApproval?.enabled;

export type ApprovalDecision = "approve" | "reject" | "correct";

export type ApprovalCommand =
  | { type: "upgradeSoldier"; forceId: ForceId; soldierId: string; points: number; equipment: Gear[]; items?: ItemPick[] }
  | { type: "decideApproval"; requestId: string; decision: ApprovalDecision; price?: number };

export const APPROVAL_COMMANDS = new Set<string>(["upgradeSoldier", "decideApproval"]);

/** Files a request; its realm is no longer ready. */
export function requestApproval(state: GameState, req: Omit<PurchaseRequest, "id" | "round">): PurchaseRequest {
  const full: PurchaseRequest = { id: newId(state, "pr"), round: state.round, ...req };
  (state.approvals ??= []).push(full);
  state.players[req.playerId]!.ready = false;
  return full;
}

export const hasPendingApproval = (state: GameState, pid: PlayerId): boolean => (state.approvals ?? []).some((r) => r.playerId === pid);

/** May `actor` (a player or the host) decide this request? */
export function mayDecide(state: GameState, actor: PlayerId | "host", req: PurchaseRequest): boolean {
  if (actor === "host") return true;
  const deputy = state.settings.purchaseApproval?.deputy ?? null;
  if (deputy !== null && actor === deputy && req.playerId !== actor) return true;
  return state.settings.inactiveHost && deputy !== null && req.playerId === deputy && actor !== deputy && !state.players[actor]?.eliminated;
}

/** A player gives a soldier more points (new skills, wargear) or equipment; paid at once. */
export function upgradeSoldier(state: GameState, mode: ModeData, actor: PlayerId, cmd: Extract<ApprovalCommand, { type: "upgradeSoldier" }>, events: GameEvent[]): void {
  const force = state.forces[cmd.forceId];
  const soldier = force?.soldiers.find((s) => s.id === cmd.soldierId);
  if (!force || force.ownerId !== actor || !soldier) throw new RuleError("UNKNOWN_SOLDIER");
  if (!Number.isInteger(cmd.points) || cmd.points < 0) throw new RuleError("BAD_SOLDIER");
  const equipment = cmd.equipment
    .map((g) => ({ name: String(g.name ?? "").trim().slice(0, 60), description: String(g.description ?? "").slice(0, 300) }))
    .filter((g) => g.name)
    .slice(0, 20);
  // 0.12.0: equipment from the price list
  const bought = priceOf(state, mode, actor, cmd.items);
  equipment.push(...bought.gear);
  const price = cmd.points + bought.cost;
  if (price === 0 && equipment.length === 0) throw new RuleError("EMPTY_SELECTION");
  const p = state.players[actor]!;
  if ((p.resources.gold ?? 0) < price) throw new RuleError("NOT_ENOUGH_RESOURCES");
  p.resources.gold = (p.resources.gold ?? 0) - price;
  const change = { points: price, equipment };
  if (approvalOn(state)) requestApproval(state, { playerId: actor, kind: "upgrade", price, forceId: force.id, soldierId: soldier.id, change });
  else applyUpgrade(state, force.id, soldier.id, change);
  events.push({ round: state.round, kind: "soldierUpgraded", visibleTo: [actor], data: { forceId: force.id, soldierId: soldier.id, name: soldier.name, points: price } });
}

function applyUpgrade(state: GameState, forceId: ForceId, soldierId: string, change: { points: number; equipment: Gear[] }): boolean {
  const soldier = state.forces[forceId]?.soldiers.find((s) => s.id === soldierId);
  if (!soldier) return false;
  soldier.points += change.points;
  soldier.equipment = [...soldier.equipment, ...change.equipment].slice(0, 40);
  return true;
}

/** Approve, reject (paid back, undone) or correct the price (difference charged or paid back) of a request. */
export function decideApproval(state: GameState, _mode: ModeData, actor: PlayerId | "host", requestId: string, decision: ApprovalDecision, price: number | undefined, events: GameEvent[]): void {
  const req = (state.approvals ?? []).find((r) => r.id === requestId);
  if (!req) throw new RuleError("UNKNOWN_REQUEST");
  if (!mayDecide(state, actor, req)) throw new RuleError("NOT_ALLOWED");
  const p = state.players[req.playerId]!;
  const recruitment = req.recruitmentId ? state.recruitments.find((r) => r.id === req.recruitmentId) : undefined;
  let finalPrice = req.price;
  if (decision === "reject") {
    p.resources.gold = (p.resources.gold ?? 0) + req.price;
    if (recruitment) state.recruitments = state.recruitments.filter((r) => r !== recruitment);
  } else {
    if (decision === "correct") {
      if (price === undefined || !Number.isInteger(price) || price < 0) throw new RuleError("BAD_SOLDIER");
      const delta = price - req.price;
      if (delta > (p.resources.gold ?? 0)) throw new RuleError("NOT_ENOUGH_RESOURCES");
      p.resources.gold = (p.resources.gold ?? 0) - delta;
      if (recruitment) recruitment.soldier.points = price;
      if (req.change) req.change.points += delta;
      finalPrice = price;
    }
    if (recruitment) delete recruitment.pending;
    if (req.kind === "upgrade" && req.change && !applyUpgrade(state, req.forceId!, req.soldierId!, req.change)) {
      // The soldier is gone (fallen, dismissed): the purchase is paid back.
      p.resources.gold = (p.resources.gold ?? 0) + finalPrice;
    }
  }
  state.approvals = (state.approvals ?? []).filter((r) => r !== req);
  events.push({ round: state.round, kind: "purchaseDecided", visibleTo: [req.playerId], data: { decision, kind: req.kind, price: finalPrice } });
}
