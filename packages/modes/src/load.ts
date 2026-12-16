import { LineCounter, isNode, parseDocument, type Document } from "yaml";
import { ensureFactionResource, factionFromType } from "./faction-types.js";
import { FILE_SCHEMAS, OPTIONAL_FILE_SCHEMAS } from "./schemas.js";
import { MODE_DATA_FORMAT, type ModeData, type ModeError, type ModeLoadResult } from "./types.js";

export const MODE_FILES = [
  "mode", "rules", "terrain", "mapgen", "resources", "buildings", "research", "factions", "seasons",
  "weather", "battle", "merchants", "edicts", "abilities", "events", "diplomacy", "units", "labels", "missions", "operations",
] as const;
export type ModeFileName = (typeof MODE_FILES)[number];
/** 0.12.0: files a mode may add (faction-types.yaml: types for factions created in the wizard). */
export const OPTIONAL_MODE_FILES = ["faction-types"] as const;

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
    // 0.12.0: map variants name existing terrains.
    const variants = (values.mapgen as ModeData["mapgen"] | undefined)?.variants ?? {};
    for (const [vid, v] of Object.entries(variants)) {
      for (const group of ["open", "clusters"] as const) {
        for (const t of Object.keys(v[group].terrains)) {
          if (!terrain[t]) errors.push({ file: "mapgen.yaml", line: lineOf(parsed.mapgen!, ["variants", vid, group, "terrains", t]), path: `variants.${vid}.${group}.terrains.${t}`, message: `Unknown terrain "${t}"` });
        }
      }
    }
  }
  const rules = values.rules as ModeData["rules"] | undefined;
  if (rules && rules.ap.max < rules.ap.perRound) {
    errors.push({ file: "rules.yaml", line: lineOf(parsed.rules!, ["ap", "max"]), path: "ap.max", message: "ap.max must be at least ap.perRound" });
  }
  // 0.11.0: resources are optional, so a cost in one the mode lacks could never be paid.
  const resources = values.resources as ModeData["resources"] | undefined;
  const research = values.research as ModeData["research"] | undefined;
  if (rules && resources) {
    const rulesErr = (path: string[], message: string) => errors.push({ file: "rules.yaml", line: lineOf(parsed.rules!, path), path: path.join("."), message });
    if (rules.claim.prestige > 0 && !resources.prestige) rulesErr(["claim", "prestige"], "Claiming costs prestige, but the mode has no prestige (set it to 0)");
    if (research && Object.keys(research).length > 0 && !resources[rules.research.currency]) rulesErr(["research", "currency"], `Unknown resource "${rules.research.currency}"`);
  }

  errors.push(...economyCrossChecks(values, parsed));
  errors.push(...militaryCrossChecks(values, parsed));
  errors.push(...realmCrossChecks(values, parsed));
  errors.push(...abilityCrossChecks(values, parsed));
  errors.push(...operationCrossChecks(values, parsed));

  // 0.12.0: optional files.
  let factionTypes: ModeData["factionTypes"];
  const typesText = files["faction-types.yaml"];
  if (typesText !== undefined) {
    const lc = new LineCounter();
    const doc = parseDocument(typesText, { lineCounter: lc, prettyErrors: false });
    if (doc.errors.length > 0) {
      for (const e of doc.errors) errors.push({ file: "faction-types.yaml", line: e.linePos?.[0]?.line ?? lc.linePos(e.pos[0]).line, path: "", message: e.message.split("\n")[0]! });
    } else {
      const p: Parsed = { doc, lc, data: doc.toJS() ?? {} };
      const res = OPTIONAL_FILE_SCHEMAS["faction-types"].safeParse(p.data);
      if (!res.success) {
        for (const issue of res.error.issues) {
          const path = issue.path.map((s) => (typeof s === "symbol" ? String(s) : s));
          errors.push({ file: "faction-types.yaml", line: lineOf(p, path), path: path.join("."), message: issue.message });
        }
      } else factionTypes = res.data;
    }
  }

  // 0.13.0: a faction's type must exist in faction-types.yaml.
  for (const [id, f] of Object.entries((values.factions as ModeData["factions"] | undefined) ?? {})) {
    if (f.type && !factionTypes?.[f.type]) errors.push({ file: "factions.yaml", line: parsed.factions ? lineOf(parsed.factions, [id, "type"]) : 1, path: `${id}.type`, message: `Unknown faction type "${f.type}"` });
  }

  if (errors.length > 0) return { ok: false, errors };
  const v = values as Record<ModeFileName, unknown>;
  // Extensions without their own build time use the rule default.
  const extTime = (v.rules as ModeData["rules"]).economy.extensionBuildTime;
  for (const b of Object.values(v.buildings as ModeData["buildings"])) for (const e of Object.values(b.extensions)) e.buildTime ??= extTime;
  const mode: ModeData = {
    format: MODE_DATA_FORMAT,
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
    buildings: v.buildings as ModeData["buildings"],
    research: v.research as ModeData["research"],
    battle: v.battle as ModeData["battle"],
    merchants: v.merchants as ModeData["merchants"],
    edicts: v.edicts as ModeData["edicts"],
    events: v.events as ModeData["events"],
    diplomacy: v.diplomacy as ModeData["diplomacy"],
    abilities: v.abilities as ModeData["abilities"],
    missions: v.missions as ModeData["missions"],
    operations: v.operations as ModeData["operations"],
    ...(factionTypes && Object.keys(factionTypes).length > 0 ? { factionTypes } : {}),
  };
  // 0.13.0: factions of a faction type get its resource name, abilities and own research.
  const typed = Object.entries(mode.factions).filter(([, f]) => f.type);
  if (typed.length > 0) {
    const tierId = Object.keys(mode.research)[0];
    for (const [id, f] of typed) {
      const { faction, group } = factionFromType(id, f.name, f.type!, factionTypes![f.type!]!);
      mode.factions[id] = { ...faction, traits: [...faction.traits, ...f.traits] };
      if (tierId) mode.research[tierId]!.groups[id] = group;
    }
    ensureFactionResource(mode);
  }
  return { ok: true, mode };
}

const UPKEEP_KEYS = new Set(["population", "foodPerRound", "goldPerRound"]);

/** Unit types and goods named in units.yaml, buildings.yaml and merchants.yaml must exist. */
function militaryCrossChecks(values: Partial<Record<ModeFileName, unknown>>, parsed: Partial<Record<ModeFileName, Parsed>>): ModeError[] {
  const errors: ModeError[] = [];
  const units = values.units as ModeData["units"] | undefined;
  const resources = values.resources as ModeData["resources"] | undefined;
  if (!units || !resources) return errors;
  const uErr = (path: (string | number)[], message: string) => errors.push({ file: "units.yaml", line: lineOf(parsed.units!, path), path: path.join("."), message });
  for (const good of Object.keys(units.supply.goods)) if (!resources[good]) uErr(["supply", "goods", good], `Unknown resource "${good}"`);
  units.startForces.forEach((f, i) =>
    f.soldiers.forEach((sd, j) => {
      if (!units.types[sd.typeId] || sd.typeId === "character") uErr(["startForces", i, "soldiers", j, "typeId"], `Unknown unit type "${sd.typeId}"`);
    }),
  );
  const buildings = values.buildings as ModeData["buildings"] | undefined;
  if (buildings) {
    const check = (path: (string | number)[], effect: Record<string, unknown>) => {
      const limits = effect.unitLimit;
      if (limits && typeof limits === "object") {
        for (const type of Object.keys(limits)) {
          if (!units.types[type]) errors.push({ file: "buildings.yaml", line: lineOf(parsed.buildings!, [...path, "unitLimit", type]), path: [...path, "unitLimit", type].join("."), message: `Unknown unit type "${type}"` });
        }
      }
    };
    for (const [id, b] of Object.entries(buildings)) {
      check([id, "effect"], b.effect);
      for (const [eid, e] of Object.entries(b.extensions)) check([id, "extensions", eid, "effect"], e.effect);
    }
  }
  const merchants = values.merchants as ModeData["merchants"] | undefined;
  if (merchants) {
    for (const [type, list] of [["A", merchants.types.A.goods], ["C", merchants.types.C.goods]] as const) {
      list.forEach((good, i) => {
        if (!resources[good]) errors.push({ file: "merchants.yaml", line: lineOf(parsed.merchants!, ["types", type, "goods", i]), path: `types.${type}.goods.${i}`, message: `Unknown resource "${good}"` });
      });
    }
  }
  return errors;
}

/** Links between buildings.yaml, research.yaml and resources.yaml must point at things that exist. */
function economyCrossChecks(values: Partial<Record<ModeFileName, unknown>>, parsed: Partial<Record<ModeFileName, Parsed>>): ModeError[] {
  const errors: ModeError[] = [];
  const buildings = values.buildings as ModeData["buildings"] | undefined;
  const research = values.research as ModeData["research"] | undefined;
  const resources = values.resources as ModeData["resources"] | undefined;
  if (!buildings || !research || !resources) return errors;
  const bErr = (path: (string | number)[], message: string) => errors.push({ file: "buildings.yaml", line: lineOf(parsed.buildings!, path), path: path.join("."), message });
  const rErr = (path: (string | number)[], message: string) => errors.push({ file: "research.yaml", line: lineOf(parsed.research!, path), path: path.join("."), message });

  const nodes = new Set(Object.values(research).flatMap((t) => Object.values(t.groups).flatMap((grp) => Object.keys(grp.nodes))));
  const levels = buildings.capital?.levels ?? {};
  const extensionIds = new Set(Object.values(buildings).flatMap((b) => Object.keys(b.extensions)));

  const checkAmounts = (path: (string | number)[], obj: Record<string, number> | undefined, allowUpkeep = false) => {
    for (const key of Object.keys(obj ?? {})) {
      if (resources[key] || (allowUpkeep && UPKEEP_KEYS.has(key))) continue;
      bErr([...path, key], `Unknown resource "${key}"`);
    }
  };
  const checkDef = (path: string[], def: { cost: Record<string, number>; upkeep: Record<string, number>; effect: ModeData["buildings"][string]["effect"]; requires: string | null }) => {
    checkAmounts([...path, "cost"], def.cost);
    checkAmounts([...path, "upkeep"], def.upkeep, true);
    checkAmounts([...path, "effect", "produces"], def.effect.produces);
    checkAmounts([...path, "effect", "consumes"], def.effect.consumes);
    if (def.requires !== null && !nodes.has(def.requires)) bErr([...path, "requires"], `Unknown research node "${def.requires}"`);
  };
  for (const [id, b] of Object.entries(buildings)) {
    checkDef([id], b);
    for (const [e, ext] of Object.entries(b.extensions)) checkDef([id, "extensions", e], ext);
    for (const [l, lvl] of Object.entries(b.levels ?? {})) {
      checkAmounts([id, "levels", l, "cost"], lvl.cost);
      if (lvl.after !== null && !levels[lvl.after]) bErr([id, "levels", l, "after"], `Unknown capital level "${lvl.after}"`);
    }
  }
  for (const [tier, t] of Object.entries(research)) {
    if (!levels[t.requires]) rErr([tier, "requires"], `Unknown capital level "${t.requires}"`);
    for (const [g, grp] of Object.entries(t.groups)) {
      for (const [id, n] of Object.entries(grp.nodes)) {
        for (const u of n.unlocks) {
          const [kind, target] = u.split(":") as [string, string | undefined];
          const ok =
            kind === "road" ||
            (kind === "building" && !!buildings[target ?? ""]) ||
            (kind === "extension" && extensionIds.has(target ?? "")) ||
            (kind === "capital" && !!levels[target ?? ""]) ||
            ["treaty", "ability", "branch", "faction"].includes(kind);
          if (!ok) rErr([tier, "groups", g, "nodes", id, "unlocks"], `Unknown unlock target "${u}"`);
        }
        // 0.13.0: an entry paid with another resource names one the mode has.
        if (n.currency && !(n.currency in resources)) rErr([tier, "groups", g, "nodes", id, "currency"], `Unknown resource "${n.currency}"`);
      }
    }
  }
  return errors;
}

/** Ritual factions, unit types and the buildings named by events must exist. */
function realmCrossChecks(values: Partial<Record<ModeFileName, unknown>>, parsed: Partial<Record<ModeFileName, Parsed>>): ModeError[] {
  const errors: ModeError[] = [];
  const edicts = values.edicts as ModeData["edicts"] | undefined;
  const events = values.events as ModeData["events"] | undefined;
  const factions = values.factions as ModeData["factions"] | undefined;
  const units = values.units as ModeData["units"] | undefined;
  const buildings = values.buildings as ModeData["buildings"] | undefined;
  const err = (file: "edicts" | "events", path: (string | number)[], message: string) =>
    errors.push({ file: `${file}.yaml`, line: lineOf(parsed[file]!, path), path: path.join("."), message });
  const unitOk = (t: string) => !units || (t in units.types && t !== "character");
  if (edicts) {
    for (const [id, r] of Object.entries(edicts.rituals)) {
      if (factions && !factions[r.faction]) err("edicts", ["rituals", id, "faction"], `Unknown faction "${r.faction}"`);
      if (r.effect.unit && !unitOk(r.effect.unit.typeId)) err("edicts", ["rituals", id, "effect", "unit", "typeId"], `Unknown unit type "${r.effect.unit.typeId}"`);
    }
    for (const [id, r] of Object.entries(edicts.interventions)) {
      if (r.effect.unit && !unitOk(r.effect.unit.typeId)) err("edicts", ["interventions", id, "effect", "unit", "typeId"], `Unknown unit type "${r.effect.unit.typeId}"`);
    }
  }
  if (events && buildings) {
    const known = new Set<string>();
    for (const [bid, b] of Object.entries(buildings)) {
      known.add(bid);
      for (const e of Object.keys(b.extensions)) known.add(e);
    }
    for (const [id, e] of Object.entries(events.random.events)) {
      for (const key of ["requires", "building"] as const) {
        const name = key === "requires" ? e.requires : e.effect.building;
        if (name && !known.has(name)) err("events", ["random", "events", id, ...(key === "requires" ? ["requires"] : ["effect", "building"])], `Unknown building or extension "${name}"`);
      }
    }
  }
  return errors;
}

/** Ability costs and mission rewards/penalties must name existing resources. */
function abilityCrossChecks(values: Partial<Record<ModeFileName, unknown>>, parsed: Partial<Record<ModeFileName, Parsed>>): ModeError[] {
  const errors: ModeError[] = [];
  const resources = values.resources as ModeData["resources"] | undefined;
  if (!resources) return errors;
  const check = (file: "abilities" | "missions", path: (string | number)[], amounts: Record<string, number> | null) => {
    for (const res of Object.keys(amounts ?? {}))
      if (!resources[res]) errors.push({ file: `${file}.yaml`, line: lineOf(parsed[file]!, [...path, res]), path: [...path, res].join("."), message: `Unknown resource "${res}"` });
  };
  const abilities = values.abilities as ModeData["abilities"] | undefined;
  for (const [id, a] of Object.entries(abilities ?? {})) check("abilities", [id, "cost"], a.cost);
  const missions = values.missions as ModeData["missions"] | undefined;
  for (const [id, m] of Object.entries(missions ?? {})) {
    check("missions", [id, "reward"], m.reward);
    check("missions", [id, "penalty"], m.penalty);
  }
  return errors;
}

/** Operations (0.10.0) must name existing resources (ap allowed in the cost), planet types and research nodes. */
function operationCrossChecks(values: Partial<Record<ModeFileName, unknown>>, parsed: Partial<Record<ModeFileName, Parsed>>): ModeError[] {
  const errors: ModeError[] = [];
  const operations = values.operations as ModeData["operations"] | undefined;
  const resources = values.resources as ModeData["resources"] | undefined;
  const terrain = values.terrain as ModeData["terrain"] | undefined;
  const research = values.research as ModeData["research"] | undefined;
  if (!operations) return errors;
  const err = (path: (string | number)[], message: string) =>
    errors.push({ file: "operations.yaml", line: lineOf(parsed.operations!, path), path: path.join("."), message });
  const nodes = research ? new Set(Object.values(research).flatMap((t) => Object.values(t.groups).flatMap((g) => Object.keys(g.nodes)))) : null;
  const checkRes = (path: (string | number)[], amounts: Record<string, number> | undefined, allowAp = false) => {
    if (!resources) return;
    for (const res of Object.keys(amounts ?? {})) if (!resources[res] && !(allowAp && res === "ap")) err([...path, res], `Unknown resource "${res}"`);
  };
  for (const [id, o] of Object.entries(operations)) {
    checkRes([id, "cost"], o.cost, true);
    checkRes([id, "result", "resources"], o.result?.resources);
    checkRes([id, "chance", "success", "resources"], o.chance?.success.resources);
    checkRes([id, "chance", "failure", "resources"], o.chance?.failure?.resources);
    if (terrain) {
      o.terrain?.forEach((t, i) => {
        if (!terrain[t]) err([id, "terrain", i], `Unknown terrain "${t}"`);
      });
    }
    if (nodes && o.requires && !nodes.has(o.requires)) err([id, "requires"], `Unknown research node "${o.requires}"`);
  }
  return errors;
}

/** Sort order of mode lists (0.11.0): by `order` in mode.yaml (default 100), then by id. */
export function modeOrder(a: { meta: { id: string; order?: number } }, b: { meta: { id: string; order?: number } }): number {
  return (a.meta.order ?? 100) - (b.meta.order ?? 100) || a.meta.id.localeCompare(b.meta.id);
}

/** 0.12.0: the key of a mode version — the id for the newest, "<id>@<version>" for an archived one. */
export const modeKey = (mode: { meta: { id: string; version: string } }, archived: boolean): string => (archived ? `${mode.meta.id}@${mode.meta.version}` : mode.meta.id);

/** The mode id of a mode key ("burning-worlds@0.1.0" → "burning-worlds"). */
export const baseModeId = (key: string): string => key.split("@")[0]!;

/** Compares version strings part by part as numbers (0.1.10 > 0.1.9). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

/** Order of a list of mode versions: by mode (`modeOrder`), the newest first, then older versions newest first. */
export function versionOrder(a: { id: string; data: ModeData }, b: { id: string; data: ModeData }): number {
  return modeOrder(a.data, b.data) || Number(a.id.includes("@")) - Number(b.id.includes("@")) || compareVersions(b.data.meta.version, a.data.meta.version);
}

