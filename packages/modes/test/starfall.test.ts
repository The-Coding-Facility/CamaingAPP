import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MODE_FILES, loadMode } from "../src/index.js";

const root = join(import.meta.dirname, "../../../modes/starfall");
const read = (dir: string): Record<string, string> => Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
const shipped = () => read(root);
const load = (files: Record<string, string>) => {
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors, null, 1));
  return res.mode;
};
const errorsOf = (files: Record<string, string>) => {
  const res = loadMode(files);
  return res.ok ? [] : res.errors.map((e) => `${e.file} ${e.path}: ${e.message}`);
};
/** Glyph names the client can draw (apps/client/src/map/glyphs.tsx). */
const glyphs = () => {
  const src = readFileSync(join(import.meta.dirname, "../../../apps/client/src/map/glyphs.tsx"), "utf8");
  const table = src.slice(src.indexOf("export const GLYPHS"), src.indexOf("};", src.indexOf("export const GLYPHS")));
  return new Set([...table.matchAll(/^\s+([a-z]+):\s*"/gm)].map((m) => m[1]!));
};

describe("Starfall mode data (0.10.0)", () => {
  it("ships every mode file and loads without errors", () => {
    expect(Object.keys(shipped()).sort()).toEqual(MODE_FILES.map((f) => `${f}.yaml`).sort());
    const m = load(shipped());
    expect(m.meta.id).toBe("starfall");
    expect(m.meta.defaultTheme).toBe("scifi");
  });

  it("is a galaxy of planets joined by routes", () => {
    const m = load(shipped());
    expect(m.mapgen.topology).toBe("routes");
    expect(m.mapgen.ruinsTerrain).toBe("ruin_world");
    expect(Object.keys(m.mapgen.defaults.weights)).toHaveLength(9);
    for (const t of Object.keys(m.mapgen.defaults.weights)) expect(m.terrain[t], t).toBeTruthy();
    expect(m.labels.field!.en).toBe("Planet");
    expect(m.terrain.gas_giant).toMatchObject({ passable: true, claimable: false });
  });

  it("has the build menu the owner asked for", () => {
    const m = load(shipped());
    expect(m.buildings.agri_complex!.effect.produces).toEqual({ food: 30 });
    expect(m.buildings.industry_complex!.effect.produces).toEqual({ industry: 20 });
    expect(m.buildings.spaceport!.effect).toMatchObject({ jumpDiscount: 1, shipyard: true });
    expect(m.buildings.research_station!.effect).toMatchObject({ researchPerRound: 15 });
    expect(m.buildings.relic_shrine!.effect).toMatchObject({ morale: 2 });
    for (const id of ["agri_complex", "industry_complex", "spaceport", "research_station", "relic_shrine", "fortification", "spy_network", "garrison"]) {
      expect(m.buildings[id]!.requires, id).toBeNull();
    }
    expect(m.buildings.garrison!.effect).toMatchObject({ recruitment: true });
  });

  it("switches on morale, food ships, the colony ship and operations", () => {
    const m = load(shipped());
    expect(m.rules.morale).toEqual({ perWin: 2, perLoss: -1, min: -10, max: 10, advantagePer: 5 });
    expect(m.units.foodShips).toMatchObject({ capacity: 50, shrinkPct: 10 });
    expect(m.rules.start.wagon).toBeTruthy();
    expect(m.labels.wagon!.en).toBe("Colony ship");
    expect(Object.keys(m.operations).length).toBeGreaterThanOrEqual(6);
  });

  it("has no roads (0.10.1): no road building, road effect, road research or road decree", () => {
    const m = load(shipped());
    expect(m.buildings.road).toBeUndefined();
    for (const [id, b] of Object.entries(m.buildings)) {
      expect(b.effect.road, id).toBeUndefined();
      for (const [x, e] of Object.entries(b.extensions)) expect(e.effect.road, `${id}.${x}`).toBeUndefined();
    }
    const unlocks = Object.values(m.research).flatMap((tier) => Object.values(tier.groups).flatMap((g) => Object.values(g.nodes).flatMap((n) => n.unlocks)));
    expect(unlocks.filter((u) => u.startsWith("road"))).toEqual([]);
    const edicts = [...Object.values(m.edicts.interventions), ...Object.values(m.edicts.rituals)].map((e) => JSON.stringify(e.effect));
    expect(edicts.some((e) => e.includes("roadCost"))).toBe(false);
    expect(m.buildings.spaceport!.effect).toMatchObject({ jumpDiscount: 1, shipyard: true });
  });

  it("describes how its planets look (0.10.1)", () => {
    const m = load(shipped());
    expect(m.terrain.gas_giant!.planet).toMatchObject({ ring: true, bands: true });
    expect(m.terrain.ice_world!.planet).toMatchObject({ caps: true });
    for (const [id, t] of Object.entries(m.terrain)) expect(t.planet, id).toBeTruthy();
  });

  it("gives every building, extension and operation a sign the app can draw", () => {
    const m = load(shipped());
    const known = glyphs();
    for (const [id, b] of Object.entries(m.buildings)) {
      expect(known.has(b.icon ?? ""), `${id}: ${b.icon}`).toBe(true);
      for (const [x, e] of Object.entries(b.extensions)) expect(known.has(e.icon ?? ""), `${id}.${x}: ${e.icon}`).toBe(true);
    }
    for (const [id, o] of Object.entries(m.operations)) expect(known.has(o.icon ?? ""), `${id}: ${o.icon}`).toBe(true);
  });

  it("names nothing from a published game", () => {
    const forbidden = ["warhammer", "space marine", "adeptus", "forge world", "imperium of man", "warp"];
    const texts = { ...shipped(), "logic/index.ts": readFileSync(join(root, "logic/index.ts"), "utf8") };
    for (const [file, text] of Object.entries(texts)) {
      const lower = text.toLowerCase();
      for (const word of forbidden) expect(lower.includes(word), `${file} names "${word}"`).toBe(false);
    }
  });
});

describe("operation cross-checks (0.10.0)", () => {
  it("reports unknown resources, planet types and research nodes in operations.yaml", () => {
    const files = shipped();
    files["operations.yaml"] =
      "bad_op:\n  name: { en: Bad, de: Schlecht }\n  text: { en: Bad, de: Schlecht }\n  rounds: 1\n  cost: { ap: 1, unobtainium: 5 }\n  terrain: [moon_base]\n  requires: no_such_node\n  result: { resources: { stardust: 1 } }\n";
    const errors = errorsOf(files);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/operations\.yaml bad_op\.cost\.unobtainium: Unknown resource/),
        expect.stringMatching(/operations\.yaml bad_op\.terrain\.0: Unknown terrain "moon_base"/),
        expect.stringMatching(/operations\.yaml bad_op\.requires: Unknown research node "no_such_node"/),
        expect.stringMatching(/operations\.yaml bad_op\.result\.resources\.stardust: Unknown resource/),
      ]),
    );
  });
});
