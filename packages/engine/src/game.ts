import { tx, type ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { RuleError } from "./errors.js";
import { generateMap } from "./mapgen.js";
import { decodeMapKey } from "./mapkey.js";
import { createRng, nextInt } from "./rng.js";
import { rollWeather } from "./season.js";
import type { GameState, PlayerState } from "./types.js";
import { newId } from "./army.js";
import { newBuildingId, startPrices } from "./migrate.js";
import { updateExplored } from "./vision.js";

export interface NewPlayer {
  id: string;
  name: string;
  factionId: string;
  color: string;
}

export function createGame(input: { mode: ModeData; settings: CampaignSettings; players: NewPlayer[] }): GameState {
  const { mode, settings, players } = input;
  if (!settings.mapKey) throw new RuleError("MAP_KEY_REQUIRED", "A map key is required to create a game");
  if (settings.startVariant !== "castle") throw new RuleError("START_VARIANT_UNAVAILABLE", "Only the castle start is available yet");
  if (players.length === 0) throw new RuleError("NO_PLAYERS", "A game needs at least one player");
  const params = decodeMapKey(settings.mapKey);
  const { fields, spawns } = generateMap(params, players.length, mode);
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
    version: 5,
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
    players: {},
    forces: {},
    recruitments: [],
    merges: [],
    battles: [],
    merchants: [],
    lastAttacked: {},
    log: [{ round: 1, kind: "gameStarted", visibleTo: "all", data: {} }],
    diplomacy: { offers: [], treaties: [], shipments: [] },
    quests: [],
    messages: [],
    appointments: [],
    winners: [],
    bans: [],
  };

  players.forEach((p, i) => {
    const resources = Object.fromEntries(Object.entries(mode.resources).map(([id, r]) => [id, r.start]));
    resources.gold = settings.startingGold;
    const player: PlayerState = { ...p, ap: settings.apPerRound, resources, ready: false, eliminated: false, explored: [], research: { done: [], pending: [] }, growthTimer: 0, starvingRounds: 0, items: [],
      edicts: { cooldowns: {}, uses: {}, decrees: [] }, effects: [], team: null, history: [], spying: [], fallen: [], abilityCooldowns: {} };
    state.players[p.id] = player;
    const capital = state.fields[spawns[order[i]!]!]!;
    capital.ownerId = p.id;
    capital.controlBy[p.id] = 100;
    capital.buildings = [{ id: newBuildingId(state), typeId: "capital", level: "fortified_city", extensions: [] }];
    mode.units.startForces.forEach((sf, n) => {
      const id = `${p.id}-f${n + 1}`;
      const soldiers = sf.soldiers.map((t) => ({ id: newId(state, "s"), kind: t.kind, name: t.name, typeId: t.typeId, models: t.models, points: t.points, equipment: [], skills: [], wounds: [] }));
      state.forces[id] = { id, ownerId: p.id, name: tx(sf.name, "en"), fieldId: capital.id, soldiers, plannedPath: [], movesThisRound: 0, supply: {} };
    });
  });
  for (const p of players) updateExplored(state, mode, p.id);
  state.weather.current = rollWeather(state, mode);
  state.weather.next = rollWeather(state, mode);
  return state;
}
