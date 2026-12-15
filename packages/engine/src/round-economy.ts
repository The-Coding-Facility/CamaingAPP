import { hasResource } from "./resources.js";
import type { ModeData } from "@warforge/modes";
import { hasAbility } from "./economy-commands.js";
import { capitalOf, economyOf } from "./economy.js";
import { armyPopulation, traitEffect } from "./army.js";
import { nextInt } from "./rng.js";
import { realmMods } from "./realm.js";
import { dropIfEmpty } from "./supply-ships.js";
import { seasonOf } from "./season.js";
import type { GameEvent, GameState, PlayerState } from "./types.js";

const inc = (p: PlayerState, res: string, v: number) => (p.resources[res] = (p.resources[res] ?? 0) + v);

/** Production, harvest, upkeep and food for one player (spec §9.5 step 5). Stocks never go below 0, except gold. */
function produce(state: GameState, mode: ModeData, p: PlayerState, harvestNow: boolean, events: GameEvent[]): { starving: boolean } {
  const e = economyOf(state, mode, p.id);
  for (const [res, v] of Object.entries(e.fixedIncome)) inc(p, res, v);

  // Working parts in order: a part runs only when all its inputs are in stock.
  let goldMade = 0;
  for (const part of e.parts) {
    const ok = Object.entries(part.consumes).every(([res, v]) => (p.resources[res] ?? 0) >= v);
    if (!ok) continue;
    for (const [res, v] of Object.entries(part.consumes)) inc(p, res, -v);
    for (const [res, v] of Object.entries(part.produces)) inc(p, res, v);
    goldMade += part.produces.gold ?? 0;
  }
  const royal = hasAbility(p, mode, "royal_interest") ? Math.floor(goldMade * 0.1) : 0;
  inc(p, "gold", royal);
  // Decrees and effects that change gold income (Tax reform), on the same base the economy page shows.
  const pct = realmMods(state, mode, p.id).goldIncomePct;
  if (pct) inc(p, "gold", Math.floor(((goldMade + royal) * pct) / 100));

  if (harvestNow) {
    for (const [res, v] of Object.entries(e.harvest)) inc(p, res, v);
    if (Object.keys(e.harvest).length) events.push({ round: state.round, kind: "harvest", visibleTo: [p.id], data: { ...e.harvest } });
  }

  // Upkeep other than food: never below 0 (gold may go negative).
  for (const [res, v] of Object.entries(e.upkeep)) {
    if (res === "food") continue;
    inc(p, res, -v);
    if (res !== "gold" && (p.resources[res] ?? 0) < 0) p.resources[res] = 0;
  }

  const need = e.foodForPopulation + (e.upkeep.food ?? 0);
  if ((p.resources.food ?? 0) >= need) {
    inc(p, "food", -need);
    return { starving: false };
  }
  p.resources.food = 0;
  return { starving: true };
}

function starve(mode: ModeData, p: PlayerState, events: GameEvent[], round: number): void {
  const s = mode.rules.economy.starvation;
  const delay = hasAbility(p, mode, "emergency_rations") ? 2 : 0;
  p.starvingRounds += 1;
  p.growthTimer = 0;
  if (p.starvingRounds > delay) p.resources.population = Math.max(0, (p.resources.population ?? 0) - s.shrinkPerRound);
  if (p.starvingRounds > s.goldPenaltyAfterRounds + delay) inc(p, "gold", -s.goldPenaltyPer10Pop * Math.ceil((p.resources.population ?? 0) / 10));
  events.push({ round, kind: "starving", visibleTo: [p.id], data: { rounds: p.starvingRounds } });
}

/** Construction, extensions and capital upgrades count down; research paid this round is finished (step 6). */
function progress(state: GameState, p: PlayerState, events: GameEvent[]): void {
  for (const id of state.fieldOrder) {
    const field = state.fields[id]!;
    if (field.ownerId !== p.id) continue;
    for (const b of field.buildings) {
      if (b.roundsLeft) {
        b.roundsLeft -= 1;
        if (b.roundsLeft <= 0) {
          delete b.roundsLeft;
          events.push({ round: state.round, kind: "constructionDone", visibleTo: [p.id], data: { fieldId: id, typeId: b.typeId } });
        }
      }
      if (b.pendingExtensions?.length) {
        for (const x of b.pendingExtensions) x.roundsLeft -= 1;
        for (const x of b.pendingExtensions.filter((x) => x.roundsLeft <= 0)) {
          b.extensions.push(x.id);
          events.push({ round: state.round, kind: "constructionDone", visibleTo: [p.id], data: { fieldId: id, typeId: b.typeId, extensionId: x.id } });
        }
        b.pendingExtensions = b.pendingExtensions.filter((x) => x.roundsLeft > 0);
        if (b.pendingExtensions.length === 0) delete b.pendingExtensions;
      }
    }
  }
  if (p.capitalUpgrade) {
    p.capitalUpgrade.roundsLeft -= 1;
    if (p.capitalUpgrade.roundsLeft <= 0) {
      const cap = capitalOf(state, p.id);
      if (cap) cap.inst.level = p.capitalUpgrade.level;
      events.push({ round: state.round, kind: "capitalUpgraded", visibleTo: [p.id], data: { level: p.capitalUpgrade.level } });
      delete p.capitalUpgrade;
    }
  }
  if (p.research.pending.length) {
    for (const n of p.research.pending) events.push({ round: state.round, kind: "researchDone", visibleTo: [p.id], data: { nodeId: n } });
    p.research.done.push(...p.research.pending);
    p.research.pending = [];
  }
}

/** Growth below the cap; a population above the cap drops to it (step 7). */
function grow(state: GameState, mode: ModeData, p: PlayerState, spring: boolean, starving: boolean): void {
  if (!hasResource(mode, "population")) return;
  const { cap } = economyOf(state, mode, p.id).population;
  const rules = mode.rules.economy;
  const pop = p.resources.population ?? 0;
  if (!starving && realmMods(state, mode, p.id).noGrowth <= 0) {
    if (pop < cap) {
      p.growthTimer += 1;
      const factionEvery = traitEffect(state, mode, p.id, "growthEveryRounds");
      if (p.growthTimer >= (factionEvery > 0 ? factionEvery : spring ? rules.growthEveryRoundsSpring : rules.growthEveryRounds)) {
        p.resources.population = pop + 1;
        p.growthTimer = 0;
      }
    } else p.growthTimer = 0;
  }
  if ((p.resources.population ?? 0) > cap) p.resources.population = cap;
}

/** Over the cap (spec §9.8): when the army needs more people than there are, random units (never characters) leave. */
function trimArmy(state: GameState, mode: ModeData, p: PlayerState, events: GameEvent[]): void {
  const pop = p.resources.population ?? 0;
  while (armyPopulation(state, mode, p.id) > pop) {
    const units = Object.values(state.forces).flatMap((f) => (f.ownerId === p.id ? f.soldiers.filter((s) => s.kind === "unit").map((s) => ({ f, s })) : []));
    if (units.length === 0) return;
    const pick = units[nextInt(state.rng, 0, units.length - 1)]!;
    pick.f.soldiers = pick.f.soldiers.filter((s) => s.id !== pick.s.id);
    dropIfEmpty(state, pick.f);
    events.push({ round: state.round, kind: "unitDisbanded", visibleTo: [p.id], data: { forceId: pick.f.id, soldierId: pick.s.id, name: pick.s.name } });
  }
}

/** Storage limits: resources with a max (prestige, gems, plunder) and the capital's gold max. */
function clamp(state: GameState, mode: ModeData, p: PlayerState): void {
  for (const [res, def] of Object.entries(mode.resources)) if (def.max != null && (p.resources[res] ?? 0) > def.max) p.resources[res] = def.max;
  const goldMax = economyOf(state, mode, p.id).goldMax;
  if (goldMax != null && (p.resources.gold ?? 0) > goldMax) p.resources.gold = goldMax;
}

/** World-market prices move `driftPct` % of the way back to their start price (step 10). */
function drift(state: GameState, mode: ModeData): void {
  const pct = mode.rules.economy.market.driftPct / 100;
  for (const [res, price] of Object.entries(state.market)) {
    const start = mode.resources[res]?.market?.start;
    if (start != null) state.market[res] = price + (start - price) * pct;
  }
}

/** Economy part of the end-of-round pipeline, run before the round number advances. */
export function runEconomy(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const season = seasonOf(state.round, mode).id;
  const per = mode.rules.seasons.roundsPerSeason;
  const harvestNow = season === mode.rules.economy.harvestSeason && (state.round - 1) % per === 0;
  state.harvestWeather = (state.harvestWeather ?? 0) + (mode.weather[state.weather.current]?.harvestPerFoodBuilding ?? 0);
  for (const p of Object.values(state.players)) {
    if (p.eliminated) continue;
    const { starving } = produce(state, mode, p, harvestNow, events);
    if (starving) starve(mode, p, events, state.round);
    else p.starvingRounds = 0;
    progress(state, p, events);
    grow(state, mode, p, season === "spring", starving);
    trimArmy(state, mode, p, events);
  }
  if (harvestNow) state.harvestWeather = 0;
}

/** Limits and market drift, after prestige was paid. */
export function finishEconomy(state: GameState, mode: ModeData): void {
  for (const p of Object.values(state.players)) clamp(state, mode, p);
  drift(state, mode);
}
