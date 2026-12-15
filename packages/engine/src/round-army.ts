import type { ModeData } from "@warforge/modes";
import { newId } from "./army.js";
import { playerEffect } from "./army-commands.js";
import { hostile } from "./diplomacy.js";
import { dropIfEmpty } from "./supply-ships.js";
import { hasAbility } from "./economy-commands.js";
import type { ForceState, GameEvent, GameState } from "./types.js";

const MASS_PRODUCED: Record<string, string> = { arrows: "mass_arrows", armor: "mass_armor", weapons: "mass_weapons" };

/** Goods one round of supply costs a force (spec §9.9): per character, per model of a unit, per siege engine. */
export function supplyCost(state: GameState, mode: ModeData, force: ForceState, good: string): number {
  const g = mode.units.supply.goods[good];
  if (!g) return 0;
  let sum = 0;
  for (const s of force.soldiers) sum += s.kind === "character" ? g.character : s.typeId === "siege_engine" ? g.siege : g.perModel * s.models;
  const ability = MASS_PRODUCED[good];
  if (ability && hasAbility(state.players[force.ownerId]!, mode, ability)) sum /= 2;
  return Math.ceil(sum);
}

/** True when a force has had this good long enough for its bonus. */
export const supplyBonus = (mode: ModeData, force: ForceState, good: string) => (force.supply[good]?.streak ?? 0) >= mode.units.supply.streakForBonus;

/** Step 5: pay supply for every force; a missing good resets the streak (interrupted potions double wound times). */
function paySupply(state: GameState, mode: ModeData, events: GameEvent[]): void {
  for (const force of Object.values(state.forces)) {
    const p = state.players[force.ownerId];
    if (!p) continue;
    for (const [good, sup] of Object.entries(force.supply)) {
      const hadBonus = supplyBonus(mode, force, good);
      if (!sup.on) {
        sup.streak = 0;
      } else {
        const cost = supplyCost(state, mode, force, good);
        if ((p.resources[good] ?? 0) >= cost) {
          p.resources[good] = (p.resources[good] ?? 0) - cost;
          sup.streak += 1;
        } else {
          sup.streak = 0;
          events.push({ round: state.round, kind: "supplyFailed", visibleTo: [p.id], data: { forceId: force.id, good } });
        }
      }
      if (good === "potions" && hadBonus && sup.streak === 0) {
        for (const s of force.soldiers) for (const w of s.wounds) if (w.roundsLeft != null) w.roundsLeft *= 2;
      }
    }
  }
}

/** Step 6: wounds heal (healing bonuses, potions ×2), unavailable soldiers come back. */
function heal(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const bonusOf = new Map<string, number>();
  for (const force of Object.values(state.forces)) {
    const pid = force.ownerId;
    if (!bonusOf.has(pid)) bonusOf.set(pid, playerEffect(state, mode, pid, "healingRateBonusPct"));
    // In enemy land (a realm without a peace or alliance treaty) wounds heal slower, unless the realm has Supply Diversion.
    const owner = state.fields[force.fieldId]?.ownerId;
    const abroad = !!owner && hostile(state, mode, pid, owner) && !hasAbility(state.players[pid]!, mode, "supply_diversion");
    const speed = (1 + (bonusOf.get(pid) ?? 0) / 100) * (supplyBonus(mode, force, "potions") ? 2 : 1) * (abroad ? mode.rules.abilities.enemyLandHealingPct / 100 : 1);
    for (const s of force.soldiers) {
      if (s.unavailableRounds && s.outSince !== state.round) {
        s.unavailableRounds -= 1;
        if (s.unavailableRounds <= 0) {
          delete s.unavailableRounds;
          delete s.outSince;
        }
      }
      for (const w of s.wounds) {
        if (w.roundsLeft == null) continue;
        let progress = (w.progress ?? 0) + speed;
        while (progress >= 1 - 1e-9 && w.roundsLeft > 0) {
          w.roundsLeft -= 1;
          progress -= 1;
        }
        w.progress = progress > 1e-9 ? progress : undefined;
        if (w.progress === undefined) delete w.progress;
      }
      const healed = s.wounds.filter((w) => w.roundsLeft === 0);
      if (healed.length > 0) {
        s.wounds = s.wounds.filter((w) => w.roundsLeft !== 0);
        events.push({ round: state.round, kind: "woundHealed", visibleTo: [pid], data: { soldierId: s.id, name: s.name } });
      }
    }
  }
}

/** Step 6: recruitments count down and become forces; pending merges form one force each. */
function progress(state: GameState, events: GameEvent[]): void {
  for (const r of state.recruitments) {
    if (r.pending) continue; // 0.12.0: waits for approval
    r.roundsLeft -= 1;
    if (r.roundsLeft > 0) continue;
    const id = newId(state, "f");
    state.forces[id] = { id, ownerId: r.playerId, name: r.soldier.name, fieldId: r.fieldId, soldiers: [r.soldier], plannedPath: [], movesThisRound: 0, supply: {} };
    events.push({ round: state.round, kind: "recruitDone", visibleTo: [r.playerId], data: { forceId: id, name: r.soldier.name, fieldId: r.fieldId } });
  }
  state.recruitments = state.recruitments.filter((r) => r.roundsLeft > 0);

  for (const m of state.merges) {
    const picked = new Set(m.soldierIds);
    const sources = Object.values(state.forces).filter((f) => f.ownerId === m.playerId && f.fieldId === m.fieldId && f.soldiers.some((s) => picked.has(s.id)));
    const soldiers = sources.flatMap((f) => f.soldiers.filter((s) => picked.has(s.id)));
    if (soldiers.length === 0) continue;
    for (const f of sources) {
      f.soldiers = f.soldiers.filter((s) => !picked.has(s.id));
      dropIfEmpty(state, f);
    }
    const id = newId(state, "f");
    state.forces[id] = { id, ownerId: m.playerId, name: m.name, fieldId: m.fieldId, soldiers, plannedPath: [], movesThisRound: 0, supply: {} };
    events.push({ round: state.round, kind: "mergeDone", visibleTo: [m.playerId], data: { forceId: id, name: m.name } });
  }
  state.merges = [];
}

/** Army part of the end-of-round pipeline: supply (step 5), healing, recruitment and merges (step 6). */
export function runArmy(state: GameState, mode: ModeData, events: GameEvent[]): void {
  paySupply(state, mode, events);
  heal(state, mode, events);
  progress(state, events);
}
