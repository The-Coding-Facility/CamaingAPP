import { axialKey, distance, neighbors } from "./hex.js";
import type { FieldId, GameState } from "./types.js";

/**
 * Map topology (0.10.0): hex maps (every field touches its six neighbours) or routes maps (planets joined by
 * routes; `q,r` only place them for drawing). Every rule that asks "next to" or "how far" goes through here.
 */
export type TopologyState = Pick<GameState, "fields" | "routes">;

const coordIndexes = new WeakMap<object, Map<string, FieldId>>();
const routeIndexes = new WeakMap<object, Map<FieldId, FieldId[]>>();

function byCoord(state: TopologyState): Map<string, FieldId> {
  let m = coordIndexes.get(state.fields);
  if (!m) {
    m = new Map(Object.values(state.fields).map((f) => [axialKey(f), f.id]));
    coordIndexes.set(state.fields, m);
  }
  return m;
}

function byRoute(routes: [FieldId, FieldId][]): Map<FieldId, FieldId[]> {
  let m = routeIndexes.get(routes);
  if (!m) {
    m = new Map();
    for (const [a, b] of routes) {
      m.set(a, [...(m.get(a) ?? []), b]);
      m.set(b, [...(m.get(b) ?? []), a]);
    }
    routeIndexes.set(routes, m);
  }
  return m;
}

/** Fields one step away. */
export function adjacentIds(state: TopologyState, id: FieldId): FieldId[] {
  const f = state.fields[id];
  if (!f) return [];
  if (state.routes) return byRoute(state.routes).get(id) ?? [];
  const idx = byCoord(state);
  return neighbors(f).flatMap((n) => idx.get(axialKey(n)) ?? []);
}

export function areAdjacent(state: TopologyState, a: FieldId, b: FieldId): boolean {
  return a !== b && adjacentIds(state, a).includes(b);
}

/** Steps between two fields: hex distance, or jumps along routes (Infinity when not connected). */
export function fieldDistance(state: TopologyState, a: FieldId, b: FieldId): number {
  const fa = state.fields[a];
  const fb = state.fields[b];
  if (!fa || !fb) return Infinity;
  if (!state.routes) return distance(fa, fb);
  if (a === b) return 0;
  let frontier = [a];
  const seen = new Set([a]);
  for (let d = 1; frontier.length > 0; d++) {
    const next: FieldId[] = [];
    for (const id of frontier) {
      for (const n of adjacentIds(state, id)) {
        if (n === b) return d;
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return Infinity;
}

/** The field itself and every field at most `range` steps away. */
export function fieldsWithin(state: TopologyState, from: FieldId, range: number): Set<FieldId> {
  const origin = state.fields[from];
  if (!origin) return new Set();
  if (!state.routes) return new Set(Object.values(state.fields).filter((f) => distance(origin, f) <= range).map((f) => f.id));
  const seen = new Set([from]);
  let frontier = [from];
  for (let d = 0; d < range && frontier.length > 0; d++) {
    const next: FieldId[] = [];
    for (const id of frontier) {
      for (const n of adjacentIds(state, id)) {
        if (seen.has(n)) continue;
        seen.add(n);
        next.push(n);
      }
    }
    frontier = next;
  }
  return seen;
}
