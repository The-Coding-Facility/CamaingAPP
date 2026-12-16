import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { factionFromType, loadMode, type FactionTypeDef } from "../src/index.js";

const root = join(import.meta.dirname, "../../../modes/burning-worlds/versions/0.1.0");
const files = (): Record<string, string> => Object.fromEntries(readdirSync(root).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(root, f), "utf8")]));
const TYPE = `
smiths:
  name: { en: Smiths, de: Schmiede }
  text: { en: "Makers.", de: "Macher." }
  resource: { name: { en: Scrap, de: Schrott } }
  research:
    - { name: { en: R1, de: R1 }, cost: 10, effects: { buildRoundsDelta: -1 } }
    - { name: { en: R2, de: R2 }, cost: 20 }
    - { name: { en: R3, de: R3 }, cost: 30 }
    - { name: { en: R4, de: R4 }, cost: 40 }
  abilities:
    - { name: { en: A1, de: A1 }, text: { en: "Taxes.", de: "Steuern." }, effects: { creditsPerField: 5 } }
    - { name: { en: A2, de: A2 }, text: { en: "x", de: "x" } }
    - { name: { en: A3, de: A3 }, text: { en: "x", de: "x" } }
    - { name: { en: A4, de: A4 }, text: { en: "x", de: "x" } }
`;

describe("factions built from a faction type (0.13.0)", () => {
  it("get the type's resource name, abilities and an own research group paid with the special resource", () => {
    const f = files();
    f["faction-types.yaml"] = TYPE;
    f["factions.yaml"] = `smith_clan:\n  name: { en: Smith clan, de: Schmiedesippe }\n  type: smiths\n`;
    const res = loadMode(f);
    if (!res.ok) throw new Error(JSON.stringify(res.errors));
    const m = res.mode;
    const clan = m.factions.smith_clan!;
    expect(clan.resource).toEqual({ en: "Scrap", de: "Schrott" });
    expect(clan.traits.map((t) => t.text.en)).toEqual(["A1: Taxes.", "A2: x", "A3: x", "A4: x"]);
    expect(clan.traits[0]!.effects).toEqual({ creditsPerField: 5 });
    const group = Object.values(m.research)[0]!.groups.smith_clan!;
    expect(group.factions).toEqual(["smith_clan"]);
    expect(Object.values(group.nodes).map((n) => [n.cost, n.currency])).toEqual([[10, "faction_resource"], [20, "faction_resource"], [30, "faction_resource"], [40, "faction_resource"]]);
    expect(Object.values(group.nodes)[0]!.effects).toEqual({ buildRoundsDelta: -1 });
    expect(m.resources.faction_resource).toBeDefined();
  });

  it("refuses a faction whose type does not exist", () => {
    const f = files();
    f["factions.yaml"] = `x:\n  name: { en: X, de: X }\n  type: nope\n`;
    const res = loadMode(f);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.some((e) => e.file === "factions.yaml" && /Unknown faction type/.test(e.message))).toBe(true);
  });

  it("is one shared function", () => {
    const type = { name: { en: "T", de: "T" }, resource: { name: { en: "R", de: "R" } }, research: [1, 2, 3, 4].map((n) => ({ name: { en: `r${n}`, de: `r${n}` }, cost: n })), abilities: [1, 2, 3, 4].map((n) => ({ name: { en: `a${n}`, de: `a${n}` }, text: { en: "t", de: "t" }, effects: {} })) } as FactionTypeDef;
    const { faction, group } = factionFromType("f1", { en: "F", de: "F" }, "t", type);
    expect(faction.type).toBe("t");
    expect(Object.keys(group.nodes)).toEqual(["f1_r1", "f1_r2", "f1_r3", "f1_r4"]);
  });
});
