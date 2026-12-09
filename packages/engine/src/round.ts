import { getModeLogic, type ModeData } from "@warforge/modes";
import { axialKey, neighbors } from "./hex.js";
import { rollWeather, seasonOf } from "./season.js";
import type { FieldId, ForceId, GameEvent, GameState, PlayerId } from "./types.js";
import { migrateState } from "./migrate.js";
import { runArmy } from "./round-army.js";
import { finishEconomy, runEconomy } from "./round-economy.js";
import { updateExplored } from "./vision.js";

/** Executes planned marches step by step; a step into a field with (or receiving) a foreign force stops. */
function executeMoves(state: GameState, events: GameEvent[]): void {
  const pos = new Map<ForceId, FieldId>(Object.values(state.forces).map((f) => [f.id, f.fieldId]));
  const stopped = new Set<ForceId>();
  const maxLen = Math.max(0, ...Object.values(state.forces).map((f) => f.plannedPath.length));
  for (let k = 0; k < maxLen; k++) {
    const proposals = Object.values(state.forces).filter((f) => !stopped.has(f.id) && f.plannedPath[k] !== undefined);
    const blocked = new Map<ForceId, Set<PlayerId>>();
    for (const f of proposals) {
      const target = f.plannedPath[k]!;
      const others = new Set<PlayerId>();
      for (const g of Object.values(state.forces)) if (g.ownerId !== f.ownerId && pos.get(g.id) === target) others.add(g.ownerId);
      for (const g of proposals) if (g.ownerId !== f.ownerId && g.plannedPath[k] === target) others.add(g.ownerId);
      if (others.size > 0) blocked.set(f.id, others);
    }
    for (const f of proposals) {
      const others = blocked.get(f.id);
      if (others) {
        stopped.add(f.id);
        events.push({ round: state.round, kind: "moveBlocked", visibleTo: [f.ownerId, ...others], data: { forceId: f.id, at: pos.get(f.id), target: f.plannedPath[k] } });
      } else pos.set(f.id, f.plannedPath[k]!);
    }
  }
  for (const f of Object.values(state.forces)) {
    f.fieldId = pos.get(f.id)!;
    f.plannedPath = [];
    f.movesThisRound = 0;
  }
}

function gainControl(state: GameState, mode: ModeData): void {
  const step = mode.rules.control.perRound;
  const touched = new Set<string>();
  for (const f of Object.values(state.forces)) {
    const field = state.fields[f.fieldId]!;
    const key = `${f.ownerId}|${field.id}`;
    if (field.ownerId !== null || touched.has(key)) continue;
    touched.add(key);
    field.controlBy[f.ownerId] = Math.min(100, (field.controlBy[f.ownerId] ?? 0) + step);
  }
}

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
  const byAxial = new Map(Object.values(state.fields).map((f) => [axialKey(f), f.id]));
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
          const dest = neighbors(field)
            .map((n) => byAxial.get(axialKey(n)))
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

/** Ends the current round (stage-1 pipeline, spec §9.5). Never mutates `input`. */
export function endRound(input: GameState, mode: ModeData): { state: GameState; events: GameEvent[] } {
  const state = structuredClone(migrateState(input, mode));
  const events: GameEvent[] = [];
  const oldSeason = seasonOf(state.round, mode).id;

  executeMoves(state, events);
  gainControl(state, mode);
  runEconomy(state, mode, events);
  runArmy(state, mode, events);
  payPrestige(state, mode);
  finishEconomy(state, mode);
  for (const p of Object.values(state.players)) {
    p.ap = Math.min(state.settings.maxAp, p.ap + state.settings.apPerRound);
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
  for (const id of Object.keys(state.players)) updateExplored(state, mode, id);
  events.push({ round: state.round, kind: "roundStarted", visibleTo: "all", data: { round: state.round, season: newSeason, weather: state.weather.current } });
  state.log.push(...events);
  return { state, events };
}
