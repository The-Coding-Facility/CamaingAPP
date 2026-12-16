import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { researchState } from "../src/economy-commands.js";
import { applyFactionConfig } from "../src/faction-config.js";
import { createGame } from "../src/game.js";
import { projectFor } from "../src/project.js";
import { burningWorlds, crowns, settings } from "./helpers.js";

const bw = burningWorlds();
const config = { factions: [{ name: "Ash Kings", typeId: "placeholdertype" }, { name: "Rust Saints", typeId: "placeholdertype" }] };

describe("faction configuration (Burning Worlds, 0.12.0)", () => {
  it("ships one placeholder faction type with a resource, 4 research entries and 4 abilities", () => {
    const type = bw.factionTypes!.placeholdertype!;
    expect(type.resource.name.en).toBeTruthy();
    expect(type.research).toHaveLength(4);
    expect(type.abilities).toHaveLength(4);
    expect(crowns().factionTypes ?? {}).toEqual({});
  });

  it("replaces the gangs with the created factions, each with its type's resource and abilities", () => {
    const mode = applyFactionConfig(bw, config);
    expect(Object.keys(mode.factions)).toEqual(["faction_1", "faction_2"]);
    expect(mode.factions.faction_1!.name).toEqual({ en: "Ash Kings", de: "Ash Kings" });
    expect(mode.factions.faction_1!.resource).toEqual(bw.factionTypes!.placeholdertype!.resource.name);
    expect(mode.factions.faction_1!.traits).toHaveLength(4);
    expect(mode.resources.faction_resource).toBeDefined();
    expect(bw.factions.gang_1).toBeDefined(); // the mode itself is untouched
    expect(applyFactionConfig(bw, { factions: [] })).toBe(bw);
    expect(applyFactionConfig(bw, undefined)).toBe(bw);
  });

  it("gives each created faction 4 research entries that only it can research", () => {
    const mode = applyFactionConfig(bw, config);
    const tier = Object.values(mode.research)[0]!;
    expect(Object.keys(tier.groups.faction_1!.nodes)).toHaveLength(4);
    expect(tier.groups.faction_1!.factions).toEqual(["faction_1"]);
    const s = createGame({ mode, settings: settings({ playerCount: 2, startingGold: 5000 }), players: [
      { id: "A", name: "Anna", factionId: "faction_1", color: "#e8545b" },
      { id: "B", name: "Brand", factionId: "faction_2", color: "#5b8fd1" },
    ] });
    const own = Object.keys(tier.groups.faction_1!.nodes)[0]!;
    const other = Object.keys(tier.groups.faction_2!.nodes)[0]!;
    expect(researchState(s, mode, "A", own)).toBe("available");
    expect(researchState(s, mode, "A", other)).toBe("FACTION_ONLY");
    expect(() => applyCommand(s, mode, "A", { type: "research", nodeId: other })).toThrow();
    // 0.13.0: type research is paid with the special resource.
    expect(() => applyCommand(s, mode, "A", { type: "research", nodeId: own })).toThrow();
    s.players.A!.resources.faction_resource = 1000;
    const after = applyCommand(s, mode, "A", { type: "research", nodeId: own }).state;
    expect(after.players.A!.research.pending).toContain(own);
    expect(projectFor(s, mode, "A").me!.resources.faction_resource).toBe(1000);
  });

  it("refuses an unknown faction type", () => {
    expect(() => applyFactionConfig(bw, { factions: [{ name: "X", typeId: "nope" }] })).toThrow(/UNKNOWN_FACTION_TYPE|faction type/);
  });
});

describe("created factions and the mode's own faction research (0.13.0)", () => {
  it("drop research groups of the factions they replace, keep groups open to all", () => {
    const m = structuredClone(bw);
    const tier = Object.keys(m.research)[0]!;
    m.research[tier]!.groups.gang_1_own = { name: { en: "G1", de: "G1" }, exclusive: false, factions: ["gang_1"], nodes: { g1_r1: { name: { en: "x", de: "x" }, cost: 1, unlocks: [] } } };
    const open = Object.keys(m.research[tier]!.groups).filter((g) => !m.research[tier]!.groups[g]!.factions);
    const out = applyFactionConfig(m, config);
    expect(out.research[tier]!.groups.gang_1_own).toBeUndefined();
    for (const g of open) expect(out.research[tier]!.groups[g]).toBeDefined();
    expect(Object.values(out.research[tier]!.groups.faction_1!.nodes).every((n) => n.currency === "faction_resource")).toBe(true);
    expect(out.factions.faction_1!.type).toBe("placeholdertype");
  });
});
