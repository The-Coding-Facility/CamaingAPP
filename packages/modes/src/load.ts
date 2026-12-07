import { LineCounter, isNode, parseDocument, type Document } from "yaml";
import { FILE_SCHEMAS } from "./schemas.js";
import type { ModeData, ModeError, ModeLoadResult } from "./types.js";

export const MODE_FILES = [
  "mode", "rules", "terrain", "mapgen", "resources", "buildings", "research", "factions", "seasons",
  "weather", "battle", "merchants", "edicts", "abilities", "events", "units", "labels",
] as const;
export type ModeFileName = (typeof MODE_FILES)[number];

interface Parsed {
  doc: Document;
  lc: LineCounter;
  data: unknown;
}

/** Line (1-based) of the deepest existing node on `path`. */
function lineOf(p: Parsed, path: (string | number)[]): number | undefined {
  for (let n = path.length; n >= 0; n--) {
    const node = n === 0 ? p.doc.contents : p.doc.getIn(path.slice(0, n), true);
    if (isNode(node) && node.range) return p.lc.linePos(node.range[0]).line;
  }
  return undefined;
}

/**
 * Parses and validates a mode folder given as `{ "<name>.yaml": text }`.
 * Never throws: problems come back as errors with file, line and path.
 */
export function loadMode(files: Record<string, string>): ModeLoadResult {
  const errors: ModeError[] = [];
  const parsed: Partial<Record<ModeFileName, Parsed>> = {};
  const values: Partial<Record<ModeFileName, unknown>> = {};

  for (const name of MODE_FILES) {
    const file = `${name}.yaml`;
    const text = files[file];
    if (text === undefined) {
      errors.push({ file, path: "", message: `File is missing: ${file}` });
      continue;
    }
    const lc = new LineCounter();
    const doc = parseDocument(text, { lineCounter: lc, prettyErrors: false });
    if (doc.errors.length > 0) {
      for (const e of doc.errors) errors.push({ file, line: e.linePos?.[0]?.line ?? lc.linePos(e.pos[0]).line, path: "", message: e.message.split("\n")[0]! });
      continue;
    }
    const p: Parsed = { doc, lc, data: doc.toJS() };
    parsed[name] = p;
    const res = FILE_SCHEMAS[name].safeParse(p.data);
    if (!res.success) {
      for (const issue of res.error.issues) {
        const path = issue.path.map((s) => (typeof s === "symbol" ? String(s) : s));
        errors.push({ file, line: lineOf(p, path), path: path.join("."), message: issue.message });
      }
      continue;
    }
    values[name] = res.data;
  }

  // Cross-checks between values (only when the involved files parsed).
  const weather = values.weather as ModeData["weather"] | undefined;
  if (weather) {
    const sum = Object.values(weather).reduce((s, w) => s + w.chance, 0);
    if (Math.abs(sum - 100) > 1e-9) errors.push({ file: "weather.yaml", line: 1, path: "", message: `Weather chances must add up to 100 (they add up to ${sum})` });
  }
  const terrain = values.terrain as ModeData["terrain"] | undefined;
  if (terrain) {
    for (const [id, t] of Object.entries(terrain)) {
      const targets = [...Object.values(t.seasonTransform ?? {}), ...(t.revertsTo ? [t.revertsTo] : [])];
      for (const target of targets) {
        if (!terrain[target]) errors.push({ file: "terrain.yaml", line: lineOf(parsed.terrain!, [id]), path: id, message: `Unknown terrain "${target}"` });
      }
      if (t.spawn.requiresAdjacent && !terrain[t.spawn.requiresAdjacent.terrain]) {
        errors.push({ file: "terrain.yaml", line: lineOf(parsed.terrain!, [id, "spawn"]), path: `${id}.spawn`, message: `Unknown terrain "${t.spawn.requiresAdjacent.terrain}"` });
      }
    }
  }
  const rules = values.rules as ModeData["rules"] | undefined;
  if (rules && rules.ap.max < rules.ap.perRound) {
    errors.push({ file: "rules.yaml", line: lineOf(parsed.rules!, ["ap", "max"]), path: "ap.max", message: "ap.max must be at least ap.perRound" });
  }

  if (errors.length > 0) return { ok: false, errors };
  const v = values as Record<ModeFileName, unknown>;
  const mode: ModeData = {
    meta: v.mode as ModeData["meta"],
    rules: v.rules as ModeData["rules"],
    terrain: v.terrain as ModeData["terrain"],
    mapgen: v.mapgen as ModeData["mapgen"],
    resources: v.resources as ModeData["resources"],
    factions: v.factions as ModeData["factions"],
    seasons: v.seasons as ModeData["seasons"],
    weather: v.weather as ModeData["weather"],
    units: v.units as ModeData["units"],
    labels: v.labels as ModeData["labels"],
    buildings: v.buildings,
    research: v.research,
    battle: v.battle,
    merchants: v.merchants,
    edicts: v.edicts,
    abilities: v.abilities,
    events: v.events,
  };
  return { ok: true, mode };
}
