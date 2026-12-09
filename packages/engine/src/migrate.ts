import type { ModeData } from "@warforge/modes";
import type { BuildingInstance, GameState, Soldier } from "./types.js";

/** Next unique building id. */
export function newBuildingId(state: GameState): string {
  state.seq += 1;
  return `b${state.seq}`;
}

/** World-market start prices of all tradable resources. */
export function startPrices(mode: ModeData): Record<string, number> {
  return Object.fromEntries(Object.entries(mode.resources).flatMap(([id, r]) => (r.market ? [[id, r.market.start]] : [])));
}

/**
 * Brings a saved state up to the current version: v0.1 saves lack the economy fields,
 * v0.2 saves keep forces as character/unit counts. Returns the same object when nothing
 * is missing; never mutates `input`.
 */
export function migrateState(input: GameState, mode: ModeData): GameState {
  if (input.version === 3) return input;
  const state = structuredClone(input) as GameState;
  if (state.version !== 2) {
    state.seq ??= 0;
    state.market ??= startPrices(mode);
    for (const id of state.fieldOrder) {
      const field = state.fields[id]!;
      field.buildings = field.buildings.map((b) => ({ ...b, id: (b as Partial<BuildingInstance>).id ?? newBuildingId(state), extensions: b.extensions ?? [] }));
    }
    for (const p of Object.values(state.players)) {
      p.research ??= { done: [], pending: [] };
      p.growthTimer ??= 0;
      p.starvingRounds ??= 0;
      for (const [res, def] of Object.entries(mode.resources)) p.resources[res] ??= def.start;
    }
  }
  // v3: rosters.
  const template = (kind: Soldier["kind"]) => mode.units.startForces.flatMap((f) => f.soldiers).find((x) => x.kind === kind);
  for (const f of Object.values(state.forces)) {
    const old = f as unknown as { characters?: number; units?: number; soldiers?: Soldier[] };
    if (!Array.isArray(old.soldiers)) {
      const soldiers: Soldier[] = [];
      const make = (kind: Soldier["kind"], n: number, label: string) => {
        const t = template(kind);
        for (let i = 0; i < n; i++) {
          state.seq += 1;
          soldiers.push({ id: `s${state.seq}`, kind, name: `${f.name}: ${label} ${i + 1}`, typeId: t?.typeId ?? "infantry", models: kind === "character" ? 1 : (t?.models ?? 10), points: t?.points ?? 100, equipment: [], skills: [], wounds: [] });
        }
      };
      make("character", old.characters ?? 0, "Character");
      make("unit", old.units ?? 0, "Unit");
      f.soldiers = soldiers;
    }
    delete old.characters;
    delete old.units;
    f.supply ??= {};
  }
  state.recruitments ??= [];
  state.merges ??= [];
  state.battles ??= [];
  state.merchants ??= [];
  state.lastAttacked ??= {};
  for (const p of Object.values(state.players)) p.items ??= [];
  state.version = 3;
  return state;
}
