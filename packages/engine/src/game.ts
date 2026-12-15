import { adjacentIds } from "./topology.js";
import { pruneResources } from "./resources.js";
import { tx, type ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { RuleError } from "./errors.js";
import { generateMap } from "./mapgen.js";
import { decodeMapKey, weightKeys } from "./mapkey.js";
import { createRng, nextInt } from "./rng.js";
import { rollWeather } from "./season.js";
import type { GameState, PlayerState } from "./types.js";
import { newId } from "./army.js";
import { newBuildingId, startPrices } from "./migrate.js";
import { updateExplored } from "./vision.js";
import { capitalStartLevel, wagonName } from "./wagon.js";
import { placeBases } from "./neutrals.js";

export interface NewPlayer {
  id: string;
  name: string;
  factionId: string;
  color: string;
}

export function createGame(input: { mode: ModeData; settings: CampaignSettings; players: NewPlayer[] }): GameState {
  const { mode, settings, players } = input;
  if (!settings.mapKey) throw new RuleError("MAP_KEY_REQUIRED", "A map key is required to create a game");
  const wagon = settings.startVariant === "wagon" ? mode.rules.start.wagon : undefined;
  if (settings.startVariant !== "castle" && !wagon) throw new RuleError("START_VARIANT_UNAVAILABLE", "This mode has no such start");
  if (players.length === 0) throw new RuleError("NO_PLAYERS", "A game needs at least one player");
  const params = decodeMapKey(settings.mapKey, weightKeys(mode));
  const { fields, spawns, routes } = generateMap(params, players.length, mode);
  const rng = createRng((params.seed ^ 0x9e3779b9) >>> 0);

  // Random spawn: shuffle which player gets which (still spread) start.
  const order = players.map((_, i) => i);
  if (settings.randomSpawn) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = nextInt(rng, 0, i);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
  }

  const state: GameState = {
    version: 8,
    seq: 0,
    market: startPrices(mode),
    modeId: mode.meta.id,
    settings,
    round: 1,
    phase: "orders",
    weather: { current: "", next: "" },
    rng,
    fields: Object.fromEntries(fields.map((f) => [f.id, f])),
    fieldOrder: fields.map((f) => f.id),
    ...(routes ? { routes } : {}),
    players: {},
    forces: {},
    recruitments: [],
    merges: [],
    battles: [],
    merchants: [],
    lastAttacked: {},
    log: [{ round: 1, kind: "gameStarted", visibleTo: "all", data: {} }],
    diplomacy: { offers: [], treaties: [], shipments: [], negotiations: [], embassies: [] },
    quests: [],
    messages: [],
    appointments: [],
    winners: [],
    bans: [],
    missions: { offers: {}, chosen: {} },
    operations: [],
  };

  players.forEach((p, i) => {
    const resources = Object.fromEntries(Object.entries(mode.resources).map(([id, r]) => [id, r.start]));
    resources.gold = wagon ? Math.floor(settings.startingGold * (1 + wagon.goldBonusPct / 100)) : settings.startingGold;
    const player: PlayerState = { ...p, ap: settings.apPerRound, resources, ready: false, eliminated: false, explored: [], research: { done: [], pending: [] }, growthTimer: 0, starvingRounds: 0, items: [],
      edicts: { cooldowns: {}, uses: {}, decrees: [], pending: [] }, effects: [], team: null, history: [], spying: [], fallen: [], abilityCooldowns: {} };
    state.players[p.id] = player;
    const capital = state.fields[spawns[order[i]!]!]!;
    if (wagon) {
      // Wagon start (0.10.0): the realm founds its capital within the first rounds.
      const id = `${p.id}-wagon`;
      state.forces[id] = { id, ownerId: p.id, kind: "wagon", name: wagonName(mode), fieldId: capital.id, soldiers: [], plannedPath: [], movesThisRound: 0, supply: {} };
    } else {
      capital.ownerId = p.id;
      capital.controlBy[p.id] = 100;
      capital.buildings = [{ id: newBuildingId(state), typeId: "capital", level: capitalStartLevel(mode), extensions: [] }];
    }
    mode.units.startForces.forEach((sf, n) => {
      const id = `${p.id}-f${n + 1}`;
      const soldiers = sf.soldiers.map((t) => ({ id: newId(state, "s"), kind: t.kind, name: t.name, typeId: t.typeId, models: t.models, points: t.points, equipment: [], skills: [], wounds: [] }));
      state.forces[id] = { id, ownerId: p.id, name: tx(sf.name, "en"), fieldId: capital.id, soldiers, plannedPath: [], movesThisRound: 0, supply: {} };
    });
  });
  // 0.11.0: a starting territory around each capital (Burning Worlds), never on another realm's spawn.
  const taken = new Set(spawns);
  for (const p of players) {
    const home = Object.values(state.fields).find((f) => f.ownerId === p.id);
    if (!home) continue;
    // Grows from the hideout one neighbour at a time, so the land stays in one piece even at the map's edge.
    const land = [home.id];
    for (let n = 0; n < mode.rules.start.territory; n++) {
      const id = land.flatMap((l) => adjacentIds(state, l)).find((id) => {
        const f = state.fields[id]!;
        return f.ownerId === null && !taken.has(id) && !!mode.terrain[f.terrain]?.claimable && !!mode.terrain[f.terrain]?.passable;
      });
      if (!id) break;
      state.fields[id]!.ownerId = p.id;
      state.fields[id]!.controlBy[p.id] = 100;
      land.push(id);
    }
  }
  // 0.12.0: neutral bases, away from every start.
  if (settings.neutrals?.enabled) state.neutrals = { bases: placeBases(state, mode, spawns), armies: [] };
  for (const p of players) updateExplored(state, mode, p.id);
  state.missions.offers = offerMissions(mode, settings, players, rng);
  state.weather.current = rollWeather(state, mode);
  state.weather.next = rollWeather(state, mode);
  if (input.settings.priceList) state.priceList = structuredClone(input.settings.priceList);
  pruneResources(state, input.mode);
  return state;
}

/**
 * Start missions: each player gets `choices` different missions from the host's list (empty = all).
 * Missions are dealt from a shuffled deck so players share none until the deck runs out.
 */
function offerMissions(mode: ModeData, settings: CampaignSettings, players: NewPlayer[], rng: ReturnType<typeof createRng>): Record<string, string[]> {
  const sm = settings.startMissions;
  if (!sm?.enabled) return {};
  const pool = (sm.offered.length > 0 ? sm.offered : Object.keys(mode.missions)).filter((id) => mode.missions[id]);
  if (pool.length === 0) return {};
  const shuffled = () => {
    const deck = [...pool];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = nextInt(rng, 0, i);
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    return deck;
  };
  let deck = shuffled();
  const offers: Record<string, string[]> = {};
  for (const p of players) {
    const mine: string[] = [];
    const want = Math.min(sm.choices, pool.length);
    while (mine.length < want) {
      if (deck.length === 0) deck = shuffled().filter((id) => !mine.includes(id));
      const next = deck.shift()!;
      if (!mine.includes(next)) mine.push(next);
    }
    offers[p.id] = mine;
  }
  return offers;
}
