import { hasResource, onlyModeResources } from "./resources.js";
import { armyPopulation, traitEffect } from "./army.js";
import { embassyStaff } from "./embassies.js";
import { fieldOutputPct, realmMods } from "./realm.js";
import type { BuildingDef, EffectDef, ExtensionDef, ModeData } from "@warforge/modes";
import type { BuildingInstance, FieldId, GameState, PlayerId } from "./types.js";
import { capitalStartLevel } from "./wagon.js";

/** Where an amount comes from or goes to: a building/extension id or a rule ("population", "capital", …). */
export interface Source {
  label: string;
  fieldId?: FieldId;
  amount: number;
}

export interface ResourceFlow {
  in: Source[];
  out: Source[];
  net: number;
}

/** One building or extension of a player, after workers were assigned. */
export interface UnitStatus {
  fieldId: FieldId;
  instanceId: string;
  /** "self" for the building, otherwise the extension id. */
  key: string;
  typeId: string;
  workers: number;
  on: boolean;
  understaffed: boolean;
  /** Finished, switched on and staffed: it works this round. */
  active: boolean;
}

/** What one working building or extension makes and uses per round (bonuses applied). */
export interface PartOutput {
  fieldId: FieldId;
  instanceId: string;
  key: string;
  produces: Record<string, number>;
  consumes: Record<string, number>;
}

export interface Economy {
  /** `envoys`: staff of the realm's embassies (0.7.0). */
  population: { total: number; cap: number; workersNeeded: number; workers: number; idle: number; army: number; envoys: number };
  /** Per-round income and spending (stocks are not checked here; see the round pipeline). */
  perRound: Record<string, ResourceFlow>;
  /** Amounts arriving at the next harvest. */
  harvest: Record<string, number>;
  researchPerRound: number;
  goldMax: number | null;
  units: UnitStatus[];
  /** Per working part, in processing order (used by the round pipeline). */
  parts: PartOutput[];
  /** Fixed per-round income (capital research). */
  fixedIncome: Record<string, number>;
  /** Per-round upkeep of switched-on parts, by resource (food upkeep included). */
  upkeep: Record<string, number>;
  /** Food the population eats per round. */
  foodForPopulation: number;
}

interface Part {
  fieldId: FieldId;
  inst: BuildingInstance;
  key: string;
  def: BuildingDef | ExtensionDef;
  workers: number;
}

const hasAbility = (state: GameState, mode: ModeData, pid: PlayerId, ability: string) =>
  state.players[pid]!.research.done.some((n) => nodeUnlocks(mode, n).includes(`ability:${ability}`));

/** What a research node unlocks (empty for unknown ids). */
export function nodeUnlocks(mode: ModeData, nodeId: string): string[] {
  for (const tier of Object.values(mode.research)) for (const g of Object.values(tier.groups)) if (g.nodes[nodeId]) return g.nodes[nodeId]!.unlocks;
  return [];
}

/** The capital building of a player (null if none). */
export function capitalOf(state: GameState, pid: PlayerId): { fieldId: FieldId; inst: BuildingInstance } | null {
  for (const id of state.fieldOrder) {
    const f = state.fields[id]!;
    if (f.ownerId !== pid) continue;
    const inst = f.buildings.find((b) => b.typeId === "capital");
    if (inst) return { fieldId: id, inst };
  }
  return null;
}

const finished = (b: { roundsLeft?: number }) => !b.roundsLeft;
const num = (v: unknown) => (typeof v === "number" ? v : 0);

/** All finished buildings and extensions of a player, in field order then building order. */
function partsOf(state: GameState, mode: ModeData, pid: PlayerId): Part[] {
  const parts: Part[] = [];
  for (const fieldId of state.fieldOrder) {
    const field = state.fields[fieldId]!;
    if (field.ownerId !== pid) continue;
    for (const inst of field.buildings) {
      if (!finished(inst) || inst.typeId === "capital") continue;
      const def = mode.buildings[inst.typeId];
      if (!def) continue;
      parts.push({ fieldId, inst, key: "self", def, workers: num(def.upkeep.population) });
      for (const e of inst.extensions) {
        const ext = def.extensions[e];
        if (ext) parts.push({ fieldId, inst, key: e, def: ext, workers: num(ext.upkeep.population) });
      }
    }
  }
  return parts;
}

function add(flows: Record<string, ResourceFlow>, res: string, dir: "in" | "out", src: Source) {
  if (src.amount === 0) return;
  const f = (flows[res] ??= { in: [], out: [], net: 0 });
  f[dir].push(src);
  f.net += dir === "in" ? src.amount : -src.amount;
}

/** Sum of an effect key over the active parts of one building instance / one field. */
const bonus = (parts: Part[], key: keyof EffectDef | string) => parts.reduce((s, p) => s + num((p.def.effect as Record<string, unknown>)[key]), 0);

/**
 * The economy of one player as it stands: population, workers, per-round flows, next harvest.
 * Workers are assigned in field order, then building order; a part without enough idle people is understaffed.
 */
export function economyOf(state: GameState, mode: ModeData, pid: PlayerId): Economy {
  const player = state.players[pid]!;
  const rules = mode.rules.economy;
  const capital = capitalOf(state, pid);
  const level = capital ? mode.buildings.capital?.levels?.[capital.inst.level ?? ""] : undefined;
  const parts = partsOf(state, mode, pid);
  // 0.11.0: without population nobody works in buildings (Burning Worlds).
  if (!hasResource(mode, "population")) for (const p of parts) p.workers = 0;
  const workingClass = hasAbility(state, mode, pid, "working_class");
  const trait = (key: string) => traitEffect(state, mode, pid, key);
  const mods = realmMods(state, mode, pid);
  const traits = { production: trait("productionPct"), farm: trait("farmOutputPct"), industry: trait("industryOutputPct"), food: trait("foodConsumptionPct"), noFood: trait("noFood") > 0, credits: trait("creditsPct") };

  // Worker needs with modifiers.
  for (const p of parts) {
    if (p.workers <= 0) continue;
    const rail = p.inst.typeId === "mine" && p.inst.extensions.includes("rail_network");
    if (rail) p.workers = Math.max(1, p.workers - 1);
    if (workingClass && p.def.keywords.includes("Staffed")) p.workers = Math.max(1, p.workers - 1);
  }

  const total = player.resources.population ?? 0;
  const army = armyPopulation(state, mode, pid);
  const envoys = embassyStaff(state, mode, pid);
  let available = Math.max(0, total - army - envoys);
  const units: UnitStatus[] = [];
  const active: Part[] = [];
  let workersNeeded = 0;
  for (const p of parts) {
    const on = !(p.inst.off ?? []).includes(p.key);
    let understaffed = false;
    if (on) {
      workersNeeded += p.workers;
      if (p.workers <= available) available -= p.workers;
      else understaffed = true;
    }
    const isActive = on && !understaffed;
    if (isActive) active.push(p);
    units.push({ fieldId: p.fieldId, instanceId: p.inst.id, key: p.key, typeId: p.inst.typeId, workers: on ? p.workers : 0, on, understaffed, active: isActive });
  }
  const workers = active.reduce((s, p) => s + p.workers, 0);

  const flows: Record<string, ResourceFlow> = {};
  const harvest: Record<string, number> = {};
  let foodBuildings = 0;
  const label = (p: Part) => (p.key === "self" ? p.inst.typeId : p.key);

  const outputs: PartOutput[] = [];
  const fixedIncome: Record<string, number> = {};
  const upkeep: Record<string, number> = {};
  const inc = (rec: Record<string, number>, k: string, v: number) => {
    if (v) rec[k] = (rec[k] ?? 0) + v;
  };

  // Capital.
  let researchPerRound = 0;
  if (level) {
    // Disease and blocked fields hit the capital's research like any building (0.10.0).
    const research = Math.floor((level.researchPerRound * fieldOutputPct(state, mode, state.fields[capital!.fieldId]!)) / 100);
    researchPerRound += research;
    inc(fixedIncome, "research_points", research);
    add(flows, "research_points", "in", { label: "capital", fieldId: capital!.fieldId, amount: research });
    // 0.11.0: Credits from the capital (the hideout's level).
    // 0.13.0: creditsPct raises it too.
    const gold = Math.floor((level.goldPerRound * (1 + traits.credits / 100) * fieldOutputPct(state, mode, state.fields[capital!.fieldId]!)) / 100);
    inc(fixedIncome, "gold", gold);
    add(flows, "gold", "in", { label: "capital", fieldId: capital!.fieldId, amount: gold });
  }
  // 0.8.0: prestige from the capital.
  if (capital && rules.capitalPrestigePerRound > 0) {
    inc(fixedIncome, "prestige", rules.capitalPrestigePerRound);
    add(flows, "prestige", "in", { label: "capital", fieldId: capital.fieldId, amount: rules.capitalPrestigePerRound });
  }
  // 0.9.0: food from the capital.
  if (capital && rules.capitalFoodPerRound > 0) {
    inc(fixedIncome, "food", rules.capitalFoodPerRound);
    add(flows, "food", "in", { label: "capital", fieldId: capital.fieldId, amount: rules.capitalFoodPerRound });
  }

  // Upkeep of every finished part that is switched on (food/gold), even when understaffed.
  for (const p of parts) {
    if ((p.inst.off ?? []).includes(p.key)) continue;
    for (const [k, v] of Object.entries(p.def.upkeep)) {
      if (k === "population") continue;
      const res = k === "foodPerRound" ? "food" : k === "goldPerRound" ? "gold" : k;
      inc(upkeep, res, v);
      add(flows, res, "out", { label: label(p), fieldId: p.fieldId, amount: v });
    }
  }

  // Output of active parts.
  for (const p of active) {
    const sameField = active.filter((q) => q.fieldId === p.fieldId);
    const sameInst = sameField.filter((q) => q.inst.id === p.inst.id);
    const field = state.fields[p.fieldId]!;
    const fieldPct = fieldOutputPct(state, mode, field);
    const town = field.buildings.some((b) => b.typeId === "settlement" || b.typeId === "capital");
    let pct = bonus(sameField, "productionBonusPct") + traits.production + mods.productionPct + (town ? mods.townProductionPct : 0);
    if (p.def.keywords.includes("Farm") || p.inst.typeId === "farm") pct += bonus(sameInst, "farmOutputBonusPct") + traits.farm;
    if (p.inst.typeId === "mine") pct += bonus(sameInst, "mineOutputBonusPct");
    if (p.inst.typeId === "mine" || p.inst.typeId === "smithy") pct += traits.industry;
    // Planet types (0.10.0): + % per resource for buildings on this terrain.
    const tb = (res: string) => mode.terrain[field.terrain]?.outputBonusPct?.[res] ?? 0;
    const boost = (v: number, res = "") => Math.floor((v * (1 + (pct + tb(res)) / 100) * fieldPct) / 100);
    // 0.13.0: creditsPct (faction abilities, research) raises Credits/gold per round of buildings.
    const scale = (v: number, res = "") => Math.floor((v * (1 + (tb(res) + (res === "gold" ? traits.credits : 0)) / 100) * fieldPct) / 100);
    const e = p.def.effect as Record<string, unknown>;
    const out: PartOutput = { fieldId: p.fieldId, instanceId: p.inst.id, key: p.key, produces: {}, consumes: {} };
    for (const [res, v] of Object.entries(p.def.effect.produces ?? {})) inc(out.produces, res, boost(v, res));
    if (fieldPct > 0) for (const [res, v] of Object.entries(p.def.effect.consumes ?? {})) inc(out.consumes, res, v);
    inc(out.produces, "gold", scale(num(e.goldPerRound), "gold"));
    inc(out.produces, "prestige", scale(num(e.prestigePerRound), "prestige"));
    inc(out.produces, "research_points", scale(num(e.researchPerRound), "research_points"));
    researchPerRound += scale(num(e.researchPerRound), "research_points");
    for (const [res, v] of Object.entries(out.produces)) add(flows, res, "in", { label: label(p), fieldId: p.fieldId, amount: v });
    for (const [res, v] of Object.entries(out.consumes)) add(flows, res, "out", { label: label(p), fieldId: p.fieldId, amount: v });
    outputs.push(out);
    if (num(e.foodPerYear)) {
      harvest.food = (harvest.food ?? 0) + boost(num(e.foodPerYear));
      foodBuildings += 1;
    }
    if (num(e.prestigePerYear)) harvest.prestige = (harvest.prestige ?? 0) + num(e.prestigePerYear);
  }

  // Rain and sandstorms since the last harvest change it per working food building; never below 0.
  if (foodBuildings > 0 && state.harvestWeather) harvest.food = Math.max(0, (harvest.food ?? 0) + state.harvestWeather * foodBuildings);

  if (hasAbility(state, mode, pid, "royal_interest")) {
    const gold = flows.gold?.in.reduce((s, x) => s + x.amount, 0) ?? 0;
    add(flows, "gold", "in", { label: "royal_interest", amount: Math.floor(gold * 0.1) });
  }

  if (mods.goldIncomePct) {
    const gold = flows.gold?.in.reduce((s, x) => s + x.amount, 0) ?? 0;
    const extra = Math.floor((gold * mods.goldIncomePct) / 100);
    if (extra) add(flows, "gold", extra > 0 ? "in" : "out", { label: "edicts", amount: Math.abs(extra) });
  }

  // 0.13.0: taxes per own territory, and the special resource of a faction type.
  const ownFields = state.fieldOrder.reduce((n, id) => n + (state.fields[id]!.ownerId === pid ? 1 : 0), 0);
  const tax = Math.floor(trait("creditsPerField") * ownFields);
  if (tax > 0) {
    inc(fixedIncome, "gold", tax);
    add(flows, "gold", "in", { label: "tax", amount: tax });
  }
  const special = Math.floor(trait("factionResourcePerRound") + trait("factionResourcePerField") * ownFields);
  if (special > 0 && hasResource(mode, "faction_resource")) {
    inc(fixedIncome, "faction_resource", special);
    add(flows, "faction_resource", "in", { label: "factionType", amount: special });
  }

  // 0.8.0: gold per head of population (after Royal Interest and edicts, which the round pays on building gold only).
  const headGold = Math.floor(total * rules.goldPerPopulation);
  if (headGold > 0) {
    inc(fixedIncome, "gold", headGold);
    add(flows, "gold", "in", { label: "population", amount: headGold });
  }

  const foodForPopulation = traits.noFood ? 0 : Math.ceil(total * rules.foodPerPopulation * (1 + traits.food / 100));
  add(flows, "food", "out", { label: "population", amount: foodForPopulation });

  // Wagon start (0.10.0): until the capital is founded the people live by the wagon, under the first level's cap.
  const wagon = !capital && Object.values(state.forces).some((f) => f.ownerId === pid && f.kind === "wagon");
  const capLevel = level ?? (wagon ? mode.buildings.capital?.levels?.[capitalStartLevel(mode)] : undefined);
  // Planet types (0.10.0): population cap per owned field of that terrain.
  const terrainCap = state.fieldOrder.reduce((s, id) => {
    const f = state.fields[id]!;
    return f.ownerId === pid ? s + (mode.terrain[f.terrain]?.populationCapBonus ?? 0) : s;
  }, 0);
  const cap =
    terrainCap +
    (capLevel?.populationCap ?? 0) +
    parts.filter((p) => !(p.inst.off ?? []).includes(p.key)).reduce((s, p) => s + num((p.def.effect as Record<string, unknown>).populationCap), 0);
  const storagePct = parts.filter((p) => !(p.inst.off ?? []).includes(p.key)).reduce((s, p) => s + num((p.def.effect as Record<string, unknown>).storageBonusPct), 0);
  const goldMax = capLevel?.goldMax == null ? null : Math.floor(capLevel.goldMax * (1 + storagePct / 100));

  // 0.11.0: what the mode does not have is not part of its economy.
  return {
    population: { total, cap, workersNeeded, workers, idle: Math.max(0, total - army - envoys - workers), army, envoys },
    perRound: onlyModeResources(mode, flows),
    harvest: onlyModeResources(mode, harvest),
    researchPerRound: hasResource(mode, "research_points") ? researchPerRound : 0,
    goldMax,
    units,
    parts: outputs,
    fixedIncome: onlyModeResources(mode, fixedIncome),
    upkeep: onlyModeResources(mode, upkeep),
    foodForPopulation: hasResource(mode, "food") ? foodForPopulation : 0,
  };
}
