import type { ModeData } from "@warforge/modes";
import { RuleError } from "./errors.js";
import { axialKey, distance, neighbors, type Axial } from "./hex.js";
import type { MapParams } from "./mapkey.js";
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

/** Unique field names like "K-251" (up to 23,400). */
function fieldNames(rng: RngState, count: number): string[] {
  const used = new Set<string>();
  return Array.from({ length: count }, () => {
    for (;;) {
      const id = `${LETTERS[nextInt(rng, 0, 25)]}-${nextInt(rng, 100, 999)}`;
      if (!used.has(id)) {
        used.add(id);
        return id;
      }
    }
  });
}

/** Spread starts by farthest-point sampling (by `dist`) among `candidates`. */
function spreadSpawns(rng: RngState, candidates: number[], playerCount: number, dist: (a: number, b: number) => number): number[] {
  if (playerCount > candidates.length) throw new RuleError("MAP_TOO_SMALL", `MAP_TOO_SMALL: ${playerCount} players need more fields`);
  const spawns: number[] = [];
  if (playerCount > 0) spawns.push(candidates[nextInt(rng, 0, candidates.length - 1)]!);
  while (spawns.length < playerCount) {
    let best = -1;
    let bestDist = -1;
    for (const c of candidates) {
      if (spawns.includes(c)) continue;
      const d = Math.min(...spawns.map((s) => dist(s, c)));
      if (d > bestDist) {
        best = c;
        bestDist = d;
      }
    }
    spawns.push(best);
  }
  return spawns;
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

/** Terrain weights of the map key that this mode knows (the ruins switch can turn its terrain off). */
function terrainWeights(params: MapParams, mode: ModeData): { value: string; weight: number }[] {
  const ruins = mode.mapgen.ruinsTerrain;
  const weights = Object.entries(params.weights)
    .filter(([t, w]) => w > 0 && mode.terrain[t] && (t !== ruins || params.ruins))
    .map(([t, w]) => ({ value: t, weight: w }));
  if (weights.length === 0) weights.push({ value: mode.terrain.plains ? "plains" : Object.keys(mode.terrain)[0]!, weight: 1 });
  return weights;
}

export interface GeneratedMap {
  fields: FieldState[];
  spawns: FieldId[];
  /** Routes maps only. */
  routes?: [FieldId, FieldId][];
}

export function generateMap(params: MapParams, playerCount: number, mode: ModeData): GeneratedMap {
  if (mode.mapgen.topology === "routes") return generateRoutesMap(params, playerCount, mode);
  if (params.variant) {
    const v = Object.values(mode.mapgen.variants ?? {})[params.variant - 1];
    if (!v) throw new RuleError("INVALID_MAP_KEY", "This mode has no such map variant");
    return generateVariantMap(params, playerCount, mode, v);
  }
  const rng = createRng(params.seed);
  const cells = layout(params.hexCount);
  const byKey = new Map(cells.map((c, i) => [axialKey(c), i]));
  const nbrs = cells.map((c) => neighbors(c).map((n) => byKey.get(axialKey(n))).filter((i): i is number => i !== undefined));
  const terrain: string[] = new Array(cells.length).fill("");

  // 1. Weighted, clustered base terrain.
  const weights = terrainWeights(params, mode);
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
  const spawns = spreadSpawns(rng, candidates, playerCount, (a, b) => distance(cells[a]!, cells[b]!));
  for (const s of spawns) terrain[s] = startTerrain;

  // 3b. No realm starts boxed in (0.11.0): a start with fewer than two passable neighbours gets a way out,
  //     a ford across a river or open land instead of an impassable field.
  const passable = (i: number) => !!mode.terrain[terrain[i]!]?.passable;
  for (const s of spawns) {
    const need = Math.min(2, nbrs[s]!.length);
    for (const n of nbrs[s]!) {
      if (nbrs[s]!.filter(passable).length >= need) break;
      if (passable(n)) continue;
      terrain[n] = terrain[n] === "river" && mode.terrain.ford ? "ford" : startTerrain;
    }
  }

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
  const ids = fieldNames(rng, cells.length);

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

type MapVariant = NonNullable<ModeData["mapgen"]["variants"]>[string];
const weighted = (w: Record<string, number>) => {
  const list = Object.entries(w).filter(([, x]) => x > 0).map(([value, weight]) => ({ value, weight }));
  return list.length > 0 ? list : Object.keys(w).slice(0, 1).map((value) => ({ value, weight: 1 }));
};

/**
 * 0.12.0: a map variant (Burning Worlds: Burned). Open land fills the map; clusters are round — a single field or a
 * field with its ring(s) — and never touch each other, so they never form chains. `openPct` of the fields stay open
 * (clusters stop short when no free room is left). No rivers; the ruins switch does not apply.
 */
function generateVariantMap(params: MapParams, playerCount: number, mode: ModeData, v: MapVariant): GeneratedMap {
  const rng = createRng(params.seed);
  const cells = layout(params.hexCount);
  const byKey = new Map(cells.map((c, i) => [axialKey(c), i]));
  const nbrs = cells.map((c) => neighbors(c).map((n) => byKey.get(axialKey(n))).filter((i): i is number => i !== undefined));
  const all = cells.map((_, i) => i);
  const target = Math.round((cells.length * (100 - (params.openPct ?? v.openPct))) / 100);

  // 1. Round clusters with open land between them.
  const cluster = cells.map(() => false);
  const taken = cells.map(() => false); // cluster fields and their neighbours
  let placed = 0;
  while (placed < target) {
    const free = all.filter((i) => !taken[i]);
    if (free.length === 0) break;
    const centre = free[nextInt(rng, 0, free.length - 1)]!;
    let radius = nextInt(rng, 0, v.clusters.maxRadius);
    let disc = [centre];
    for (; radius > 0; radius--) {
      const d = all.filter((i) => distance(cells[centre]!, cells[i]!) <= radius);
      if (d.length <= target - placed && d.every((i) => !taken[i])) {
        disc = d;
        break;
      }
    }
    for (const i of disc) {
      cluster[i] = true;
      taken[i] = true;
      for (const n of nbrs[i]!) taken[n] = true;
    }
    placed += disc.length;
  }

  // 2. Terrain: open land in patches (like the standard map), clusters by their weights.
  const terrain: string[] = new Array(cells.length).fill("");
  const open = weighted(v.open.terrains);
  const inside = weighted(v.clusters.terrains);
  for (const i of shuffle(rng, [...all])) {
    if (cluster[i]) {
      terrain[i] = pickWeighted(rng, inside);
      continue;
    }
    const near = nbrs[i]!.filter((n) => !cluster[n] && terrain[n]);
    terrain[i] = near.length > 0 && nextFloat(rng) < CLUSTER_CHANCE ? terrain[near[nextInt(rng, 0, near.length - 1)]!]! : pickWeighted(rng, open);
  }

  // 3. Starts on open land (on a start terrain), spread out.
  const openTerrains = Object.keys(v.open.terrains);
  const startTerrain = openTerrains.find((t) => mode.terrain[t]?.spawn.allowStart) ?? openTerrains[0]!;
  const openCells = all.filter((i) => !cluster[i] && mode.terrain[terrain[i]!]?.passable);
  const candidates = openCells.length >= playerCount ? openCells : all.filter((i) => mode.terrain[terrain[i]!]?.passable);
  const spawns = spreadSpawns(rng, candidates, playerCount, (a, b) => distance(cells[a]!, cells[b]!));
  for (const s of spawns) if (!cluster[s]) terrain[s] = startTerrain;

  // 4. Names and neutral camps (on open land, away from starts).
  const ids = fieldNames(rng, cells.length);
  const camp = cells.map(() => false);
  if (params.camps) {
    for (const i of openCells) {
      if (spawns.some((s) => distance(cells[s]!, cells[i]!) < 3)) continue;
      if (nextFloat(rng) < CAMP_CHANCE) camp[i] = true;
    }
  }
  const fields: FieldState[] = cells.map((c, i) => ({ id: ids[i]!, q: c.q, r: c.r, terrain: terrain[i]!, baseTerrain: terrain[i]!, ownerId: null, controlBy: {}, road: false, buildings: [], camp: camp[i]! }));
  return { fields, spawns: spawns.map((s) => ids[s]!) };
}

/** Pixel-like position of a cell (pointy-top hex centres, size 1). */
const pos = (c: Axial) => ({ x: Math.sqrt(3) * (c.q + c.r / 2), y: 1.5 * c.r });

function segmentsCross(a: Axial, b: Axial, c: Axial, d: Axial): boolean {
  const [p, q, r, s] = [pos(a), pos(b), pos(c), pos(d)];
  const cross = (o: { x: number; y: number }, u: { x: number; y: number }, v: { x: number; y: number }) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
  const d1 = cross(r, s, p);
  const d2 = cross(r, s, q);
  const d3 = cross(p, q, r);
  const d4 = cross(p, q, s);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Distance from point p to the segment a–b (in `pos` units). */
function pointToSegment(p: Axial, a: Axial, b: Axial): number {
  const [P, A, B] = [pos(p), pos(a), pos(b)];
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const t = Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(P.x - (A.x + t * dx), P.y - (A.y + t * dy));
}

/**
 * Routes maps (0.10.0): `hexCount` planets on a sparse hex lattice (at least `minSpacing` apart), joined by a
 * crossing-free network: a minimum spanning tree (always planar), routes to each planet's `nearest` planets and
 * `rivers` extra routes where they cross nothing and pass no other planet.
 */
function generateRoutesMap(params: MapParams, playerCount: number, mode: ModeData): GeneratedMap {
  const rng = createRng(params.seed);
  const cfg = mode.mapgen.routes ?? { minSpacing: 2, nearest: 2 };
  const n = params.hexCount;

  // 1. Planet positions.
  let cells: Axial[] = [];
  for (let area = n * (cfg.minSpacing * cfg.minSpacing + 1); cells.length < n; area = Math.ceil(area * 1.4)) {
    cells = [];
    for (const c of shuffle(rng, layout(area))) {
      if (cells.every((o) => distance(o, c) >= cfg.minSpacing)) cells.push(c);
      if (cells.length === n) break;
    }
  }
  cells.sort((a, b) => a.r - b.r || a.q - b.q);

  // 2. Planet types.
  const weights = terrainWeights(params, mode);
  const terrain = cells.map(() => pickWeighted(rng, weights));

  // 3. Routes.
  const pairs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j, Math.hypot(pos(cells[i]!).x - pos(cells[j]!).x, pos(cells[i]!).y - pos(cells[j]!).y)]);
  pairs.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
  const edges: [number, number][] = [];
  const has = new Set<string>();
  const add = (i: number, j: number) => {
    edges.push([i, j]);
    has.add(`${i},${j}`);
  };
  const fits = (i: number, j: number) =>
    !has.has(`${i},${j}`) &&
    !edges.some(([a, b]) => a !== i && a !== j && b !== i && b !== j && segmentsCross(cells[i]!, cells[j]!, cells[a]!, cells[b]!)) &&
    !cells.some((c, k) => k !== i && k !== j && pointToSegment(c, cells[i]!, cells[j]!) < 0.6);
  const parent = cells.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)));
  for (const [i, j] of pairs) {
    if (root(i) === root(j)) continue;
    parent[root(i)] = root(j);
    add(i, j);
  }
  for (let i = 0; i < n; i++) {
    const near = pairs.filter(([a, b]) => a === i || b === i).slice(0, cfg.nearest);
    for (const [a, b] of near) if (fits(a, b)) add(a, b);
  }
  const extra = shuffle(rng, pairs.filter(([, , d]) => d <= 4 * cfg.minSpacing).map(([a, b]) => [a, b] as [number, number]));
  let added = 0;
  for (const [a, b] of extra) {
    if (added >= params.rivers) break;
    if (fits(a, b)) {
      add(a, b);
      added++;
    }
  }
  const adj = cells.map(() => [] as number[]);
  for (const [a, b] of edges) {
    adj[a]!.push(b);
    adj[b]!.push(a);
  }
  const jumps = (from: number): number[] => {
    const d = cells.map(() => Infinity);
    d[from] = 0;
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const x of adj[cur]!) {
        if (d[x] !== Infinity) continue;
        d[x] = d[cur]! + 1;
        queue.push(x);
      }
    }
    return d;
  };

  // 4. Starts spread by jumps, on start terrain.
  const startTerrain = Object.entries(mode.terrain).find(([, t]) => t.spawn.allowStart)?.[0] ?? terrain[0]!;
  const candidates = cells.map((_, i) => i).filter((i) => mode.terrain[terrain[i]!]?.passable && mode.terrain[terrain[i]!]?.claimable);
  const table = new Map<number, number[]>();
  const jumpsFrom = (i: number) => table.get(i) ?? (table.set(i, jumps(i)), table.get(i)!);
  const spawns = spreadSpawns(rng, candidates, playerCount, (a, b) => jumpsFrom(a)[b]!);
  for (const s of spawns) terrain[s] = startTerrain;

  // 5. Names and neutral garrisons (at least 2 jumps from every start).
  const ids = fieldNames(rng, n);
  const camp = cells.map(() => false);
  if (params.camps) {
    for (const i of candidates) {
      if (spawns.some((s) => jumpsFrom(s)[i]! < 2)) continue;
      if (nextFloat(rng) < CAMP_CHANCE * 2) camp[i] = true;
    }
  }
  const fields: FieldState[] = cells.map((c, i) => ({ id: ids[i]!, q: c.q, r: c.r, terrain: terrain[i]!, baseTerrain: terrain[i]!, ownerId: null, controlBy: {}, road: false, buildings: [], camp: camp[i]! }));
  const routes = edges.map(([a, b]) => [ids[a]!, ids[b]!] as [FieldId, FieldId]);
  return { fields, spawns: spawns.map((s) => ids[s]!), routes };
}
