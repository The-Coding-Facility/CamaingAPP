import { applyPendingPriceList } from "./price-list.js";
import { pruneResources } from "./resources.js";
import { getModeLogic, type ModeData } from "@warforge/modes";
import { adjacentIds } from "./topology.js";
import { settleWagons } from "./wagon.js";
import { runOperations } from "./operations.js";
import { runSupplyShips } from "./supply-ships.js";
import { rollWeather, seasonOf } from "./season.js";
import { openBattles, resolveMoves } from "./battle.js";
import { expireMerchants } from "./merchant.js";
import { RuleError } from "./errors.js";
import type { GameEvent, GameState } from "./types.js";
import { migrateState } from "./migrate.js";
import { runArmy } from "./round-army.js";
import { traitEffect } from "./army.js";
import { finishEconomy, runEconomy } from "./round-economy.js";
import { payDecrees, runPendingDecrees } from "./edicts.js";
import { rollRandomEvents } from "./events.js";
import { gainControl } from "./control.js";
import { runDiplomacy } from "./diplomacy.js";
import { runEmbassies } from "./embassies.js";
import { announceQuests, expireQuests } from "./quests.js";
import { checkVictory } from "./victory.js";
import { expireRealmEffects, spreadDisease } from "./realm.js";
import { updateExplored } from "./vision.js";
import { spawnNeutrals } from "./neutrals.js";

function payPrestige(state: GameState, mode: ModeData): void {
  const { perClaimedFields, gain } = mode.rules.prestige;
  const max = mode.resources.prestige?.max ?? Infinity;
  for (const p of Object.values(state.players)) {
    const claimed = state.fieldOrder.filter((id) => state.fields[id]!.ownerId === p.id).length;
    const add = Math.floor(claimed / perClaimedFields) * gain;
    p.resources.prestige = Math.min(max, (p.resources.prestige ?? 0) + add);
  }
}

function applySeasonChange(state: GameState, mode: ModeData, season: string, events: GameEvent[]): void {
  for (const id of state.fieldOrder) {
    const field = state.fields[id]!;
    const base = mode.terrain[field.baseTerrain];
    const target = base?.seasonTransform?.[season];
    if (target && field.terrain !== target) {
      field.terrain = target;
      continue;
    }
    const current = mode.terrain[field.terrain];
    if (!target && field.terrain !== field.baseTerrain && current?.revertsTo) {
      field.terrain = current.revertsTo;
      if (current.destroyBuildingsOnRevert) {
        if (field.buildings.length > 0) events.push({ round: state.round, kind: "buildingsLost", visibleTo: field.ownerId ? [field.ownerId] : "all", data: { fieldId: id } });
        field.buildings = [];
        field.ownerId = null;
        field.controlBy = {};
      }
      if (!mode.terrain[field.terrain]?.passable) {
        for (const force of Object.values(state.forces)) {
          if (force.fieldId !== id) continue;
          const dest = adjacentIds(state, field.id)
            .find((n) => n && mode.terrain[state.fields[n]!.terrain]?.passable && !Object.values(state.forces).some((o) => o.ownerId !== force.ownerId && o.fieldId === n));
          if (dest) {
            force.fieldId = dest;
            events.push({ round: state.round, kind: "forcePushed", visibleTo: [force.ownerId], data: { forceId: force.id, from: id, to: dest } });
          }
        }
      }
    }
  }
}

/**
 * Ends the current round (spec §9.5). Never mutates `input`.
 * In the orders phase marches are resolved first; if that starts battles the round pauses in the
 * intermission phase. Called again in the intermission (all battles resolved) it finishes the round.
 */
export function endRound(input: GameState, mode: ModeData): { state: GameState; events: GameEvent[] } {
  const state = structuredClone(migrateState(input, mode));
  const events: GameEvent[] = [];
  if (state.phase === "ended") throw new RuleError("PHASE", "The campaign has ended");
  if (state.phase === "orders") {
    resolveMoves(state, mode, events);
    if (openBattles(state).length > 0) {
      state.phase = "intermission";
      for (const p of Object.values(state.players)) p.ready = false;
      events.push({ round: state.round, kind: "intermission", visibleTo: "all", data: { battles: state.battles.length } });
      state.log.push(...events);
      pruneResources(state, mode);
      return { state, events };
    }
  } else if (openBattles(state).length > 0) {
    throw new RuleError("BATTLES_OPEN", "Every battle needs a result first");
  }
  finishRound(state, mode, events);
  state.log.push(...events);
  pruneResources(state, mode);
  return { state, events };
}

/** Steps 4–11 of the round, run exactly once per round. */
function finishRound(state: GameState, mode: ModeData, events: GameEvent[]): void {
  const oldSeason = seasonOf(state.round, mode).id;
  state.phase = "orders";
  state.battles = [];
  applyPendingPriceList(state, events);
  expireMerchants(state);
  settleWagons(state, mode, events);
  gainControl(state, mode);
  runEconomy(state, mode, events);
  spawnNeutrals(state, mode, events);
  runArmy(state, mode, events);
  runSupplyShips(state, mode, events);
  payPrestige(state, mode);
  payDecrees(state, mode, events);
  expireQuests(state, events);
  finishEconomy(state, mode);
  spreadDisease(state, mode, events);
  runOperations(state, mode, events);
  for (const p of Object.values(state.players)) {
    // 0.13.0: faction abilities and research can add action points.
    p.ap = Math.min(state.settings.maxAp, p.ap + state.settings.apPerRound + Math.max(0, traitEffect(state, mode, p.id, "apPerRound")));
    p.ready = false;
  }

  state.round += 1;
  const newSeason = seasonOf(state.round, mode).id;
  if (newSeason !== oldSeason) {
    applySeasonChange(state, mode, newSeason, events);
    getModeLogic(state.modeId).onSeasonChange?.(state, mode, oldSeason, newSeason);
  }
  state.weather.current = state.weather.next;
  state.weather.next = rollWeather(state, mode);
  expireRealmEffects(state);
  runPendingDecrees(state, events);
  runDiplomacy(state, events);
  runEmbassies(state, events);
  announceQuests(state, events);
  rollRandomEvents(state, mode, events);
  for (const id of Object.keys(state.players)) updateExplored(state, mode, id);
  for (const p of Object.values(state.players)) p.history = [...p.history, { round: state.round, resources: { ...p.resources } }].slice(-60);
  events.push({ round: state.round, kind: "roundStarted", visibleTo: "all", data: { round: state.round, season: newSeason, weather: state.weather.current } });
  checkVictory(state, mode, events);
}
