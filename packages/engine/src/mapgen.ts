import type { ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import { axialKey, distance, neighbors, type Axial } from "./hex.js";
import type { MapParams, TerrainWeightKey } from "./mapkey.js";
import { createRng, nextFloat, nextInt, pickWeighted, type RngState } from "./rng.js";
import type { FieldId, FieldState } from "./types.js";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const CLUSTER_CHANCE = 0.6; // builder may tune: chance a cell copies a neighbor's terrain
const CAMP_CHANCE = 0.04; // share of eligible fields that get a neutral camp

function shuffle<T>(rng: RngState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = nextInt(rng, 0, i);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

/** Odd-row offset layout converted to axial coordinates (roughly rectangular). */
function layout(hexCount: number): Axial[] {
  const width = Math.ceil(Math.sqrt(hexCount * 1.3));
  return Array.from({ length: hexCount }, (_, i) => {
    const row = Math.floor(i / width);
    const col = i % width;
    return { q: col - Math.floor(row / 2), r: row };
  });
}

export function generateMap(params: MapParams, playerCount: number, mode: ModeData): { fields: FieldState[]; spawns: FieldId[] } {
  const rng = createRng(params.seed);
  const cells = layout(params.hexCount);
  const byKey = new Map(cells.map((c, i) => [axialKey(c), i]));
  const nbrs = cells.map((c) => neighbors(c).map((n) => byKey.get(axialKey(n))).filter((i): i is number => i !== undefined));
  const terrain: string[] = new Array(cells.length).fill("");

  // 1. Weighted, clustered base terrain.
  const weights = (Object.entries(params.weights) as [TerrainWeightKey, number][])
    .filter(([t, w]) => w > 0 && mode.terrain[t] && (t !== "ruins" || params.ruins))
    .map(([t, w]) => ({ value: t as string, weight: w }));
  if (weights.length === 0) weights.push({ value: "plains", weight: 1 });
  for (const i of shuffle(rng, cells.map((_, i) => i))) {
    const assigned = nbrs[i]!.filter((n) => terrain[n] && terrain[n] !== "ruins");
    if (assigned.length > 0 && nextFloat(rng) < CLUSTER_CHANCE) terrain[i] = terrain[assigned[nextInt(rng, 0, assigned.length - 1)]!]!;
    else terrain[i] = pickWeighted(rng, weights);
  }

  // 2. Rivers: random walks of at least minLength cells, each with at least minFords fords.
  const { minLength, minFords } = mode.mapgen.river;
  if (mode.terrain.river && mode.terrain.ford && params.hexCount >= minLength * 2) {
    for (let r = 0; r < params.rivers; r++) {
      for (let attempt = 0; attempt < 20; attempt++) {
        const target = minLength + nextInt(rng, 0, Math.max(0, Math.floor(Math.sqrt(params.hexCount) / 2)));
        const start = nextInt(rng, 0, cells.length - 1);
        if (terrain[start] === "river" || terrain[start] === "ford") continue;
        const path = [start];
        const inPath = new Set(path);
        while (path.length < target) {
          const options = nbrs[path.at(-1)!]!.filter((n) => !inPath.has(n) && terrain[n] !== "river" && terrain[n] !== "ford");
          if (options.length === 0) break;
          const next = options[nextInt(rng, 0, options.length - 1)]!;
          path.push(next);
          inPath.add(next);
        }
        if (path.length < minLength) continue;
        for (const i of path) terrain[i] = "river";
        const fordSlots = shuffle(rng, path.slice(1, -1));
        for (let f = 0; f < Math.max(minFords, 1) && f < fordSlots.length; f++) terrain[fordSlots[f]!] = "ford";
        break;
      }
    }
  }

  // 3. Spawns by farthest-point sampling on passable, non-river cells.
  const startTerrain = Object.entries(mode.terrain).find(([, t]) => t.spawn.allowStart)?.[0] ?? "plains";
  const candidates = cells
    .map((_, i) => i)
    .filter((i) => mode.terrain[terrain[i]!]?.passable && terrain[i] !== "ford" && !mode.terrain[terrain[i]!]?.revertsTo);
  if (playerCount > candidates.length) throw new RuleError("MAP_TOO_SMALL", `MAP_TOO_SMALL: ${playerCount} players need more fields`);
  const spawns: number[] = [];
  if (playerCount > 0) spawns.push(candidates[nextInt(rng, 0, candidates.length - 1)]!);
  while (spawns.length < playerCount) {
    let best = -1;
    let bestDist = -1;
    for (const c of candidates) {
      if (spawns.includes(c)) continue;
      const d = Math.min(...spawns.map((s) => distance(cells[s]!, cells[c]!)));
      if (d > bestDist) {
        best = c;
        bestDist = d;
      }
    }
    spawns.push(best);
  }
  for (const s of spawns) terrain[s] = startTerrain;

  // 4. Adjacency rules (e.g. quicksand needs two desert neighbours); never touches spawns.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < cells.length; i++) {
      const req = mode.terrain[terrain[i]!]?.spawn.requiresAdjacent;
      if (!req || spawns.includes(i)) continue;
      const count = nbrs[i]!.filter((n) => terrain[n] === req.terrain).length;
      if (count < req.min) terrain[i] = req.terrain;
    }
  }

  // 5. Unique field names like "K-251".
  const used = new Set<string>();
  const ids = cells.map(() => {
    for (;;) {
      const id = `${LETTERS[nextInt(rng, 0, 25)]}-${nextInt(rng, 100, 999)}`;
      if (!used.has(id)) {
        used.add(id);
        return id;
      }
    }
  });

  // 6. Neutral camps away from spawns.
  const camp = cells.map(() => false);
  if (params.camps) {
    for (const i of candidates) {
      if (spawns.some((s) => distance(cells[s]!, cells[i]!) < 3)) continue;
      if (nextFloat(rng) < CAMP_CHANCE) camp[i] = true;
    }
  }

  const fields: FieldState[] = cells.map((c, i) => ({
    id: ids[i]!,
    q: c.q,
    r: c.r,
    terrain: terrain[i]!,
    baseTerrain: terrain[i]!,
    ownerId: null,
    controlBy: {},
    road: false,
    buildings: [],
    camp: camp[i]!,
  }));
  return { fields, spawns: spawns.map((s) => ids[s]!) };
}
