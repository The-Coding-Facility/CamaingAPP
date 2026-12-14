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

/** Settings added after a campaign was created get their defaults. */
const SETTING_DEFAULTS = { dominationPct: 60, roundLimit: 36, inactiveHost: false };

/**
 * Brings a saved state up to the current version: v0.1 saves lack the economy fields,
 * v0.2 saves keep forces as character/unit counts, v0.3 saves lack the realm. Returns the
 * same object when nothing is missing; never mutates `input`.
 */
export function migrateState(input: GameState, mode: ModeData): GameState {
  if (input.version === 8) return input;
  const state = structuredClone(input) as GameState;
  if (state.version === 7) return addStage10(state);
  if (state.version === 6) return addStage10(addPendingDecrees(state));
  if (state.version === 5) return addStage10(addPendingDecrees(addEmbassies(state)));
  if (state.version === 4) return addStage10(addPendingDecrees(addEmbassies(addAbilities(state))));
  if (state.version === 3) return addStage10(addPendingDecrees(addEmbassies(addAbilities(addRealm(state)))));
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
  return addStage10(addPendingDecrees(addEmbassies(addAbilities(addRealm(state)))));
}

/** v8 (0.10.0): wagon start, routes maps, operations, food ships, morale. Absent fields keep their meaning. */
function addStage10(state: GameState): GameState {
  state.operations ??= [];
  state.version = 8;
  return state;
}

/** v7: decrees issued or revoked with a delay. */
function addPendingDecrees(state: GameState): GameState {
  for (const p of Object.values(state.players)) p.edicts.pending ??= [];
  state.version = 7;
  return state;
}

/** v6: negotiations and embassies. */
function addEmbassies(state: GameState): GameState {
  state.diplomacy.negotiations ??= [];
  state.diplomacy.embassies ??= [];
  state.version = 6;
  return state;
}

/** v5: ability cooldowns and bans. */
function addAbilities(state: GameState): GameState {
  for (const p of Object.values(state.players)) p.abilityCooldowns ??= {};
  state.bans ??= [];
  state.missions ??= { offers: {}, chosen: {} };
  state.version = 5;
  return state;
}

/** v4: edicts, diplomacy, quests, messages, calendar, victory. */
function addRealm(state: GameState): GameState {
  state.settings = { ...SETTING_DEFAULTS, ...state.settings };
  for (const p of Object.values(state.players)) {
    p.edicts ??= { cooldowns: {}, uses: {}, decrees: [], pending: [] };
    p.effects ??= [];
    p.team ??= null;
    p.history ??= [];
    p.spying ??= [];
    p.fallen ??= [];
  }
  state.diplomacy ??= { offers: [], treaties: [], shipments: [], negotiations: [], embassies: [] };
  state.quests ??= [];
  state.messages ??= [];
  state.appointments ??= [];
  state.winners ??= [];
  state.version = 4;
  return state;
}
