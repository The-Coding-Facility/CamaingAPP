import { describe, expect, it } from "vitest";
import { KNOWN_EFFECTS } from "../src/army.js";
import { applyCommand } from "../src/commands.js";
import { createGame } from "../src/game.js";
import { encodeMapKey, weightKeys } from "../src/mapkey.js";
import { endRound } from "../src/round.js";
import { burningWorlds, settings } from "./helpers.js";

const TYPES = ["foundry_kin", "furnace_brutes", "venom_sisters", "technocrats", "ember_zealots", "shade_whisperers", "spire_wardens", "butcher_cult", "hollow_choir", "brood_miners", "bounty_seekers", "exiles", "chain_giants", "desert_idiots", "deepdelvers"];
const EARN = ["factionResourcePerRound", "factionResourcePerField", "factionResourcePerKill", "factionResourcePerBattle"];

describe("Burning Worlds 0.2.0 (0.13.0)", () => {
  const m = burningWorlds();

  it("is version 0.2.0 with 15 faction types instead of the placeholder", () => {
    expect(m.meta.version).toBe("0.2.0");
    expect(Object.keys(m.factionTypes!).sort()).toEqual([...TYPES].sort());
    expect(m.factionTypes!.placeholdertype).toBeUndefined();
    expect(m.factionTypes!.technocrats!.name).toEqual({ en: "Technocrats", de: "Technokraten" });
    expect(m.factionTypes!.desert_idiots!.name).toEqual({ en: "Desert Idiots", de: "Wüstenidioten" });
  });

  it("gives every type a role, a special resource it earns, 4 abilities and 4 research entries the app understands", () => {
    for (const [id, type] of Object.entries(m.factionTypes!)) {
      expect(type.text?.en, id).toBeTruthy();
      expect(type.abilities, id).toHaveLength(4);
      expect(type.research, id).toHaveLength(4);
      const keys = [...type.abilities.flatMap((a) => Object.keys(a.effects)), ...type.research.flatMap((r) => Object.keys(r.effects ?? {}))];
      for (const k of keys) expect(KNOWN_EFFECTS, `${id}: ${k}`).toContain(k);
      expect(type.abilities.some((a) => EARN.some((k) => k in a.effects)), `${id} earns its resource`).toBe(true);
      expect(type.research.every((r) => r.cost > 0 && Object.keys(r.effects ?? {}).length > 0), `${id} research does something`).toBe(true);
    }
  });

  it("the police levy taxes on territories", () => {
    expect(m.factionTypes!.spire_wardens!.abilities.some((a) => (a.effects.creditsPerField as number) > 0)).toBe(true);
  });

  it("replaces Gang 1–8 with 15 ready factions, one per type", () => {
    expect(m.factions.gang_1).toBeUndefined();
    const ids = Object.keys(m.factions);
    expect(ids).toHaveLength(15);
    expect(new Set(ids.map((id) => m.factions[id]!.type))).toEqual(new Set(TYPES));
    for (const f of Object.values(m.factions)) {
      expect(f.name).toEqual(m.factionTypes![f.type!]!.name);
      expect(f.traits).toHaveLength(4);
      expect(f.resource).toEqual(m.factionTypes![f.type!]!.resource.name);
    }
    const tier = Object.values(m.research)[0]!;
    for (const id of ids) expect(Object.values(tier.groups[id]!.nodes).every((n) => n.currency === "faction_resource")).toBe(true);
  });

  it("takes 6 rounds to build anything, the hideout upgrade too, and pays plunder as Credits", () => {
    for (const [id, b] of Object.entries(m.buildings)) if (id !== "capital") expect(b.buildTime, id).toBe(6);
    expect(m.rules.economy.capitalUpgradeTime).toBe(6);
    expect(m.battle.plunderResource).toBe("gold");
    expect(m.resources.faction_resource).toBeDefined();
  });
});

describe("a Burning Worlds 0.2.0 campaign (0.13.0)", () => {
  const m = burningWorlds();
  const s0 = () =>
    createGame({ mode: m, settings: { ...settings({ playerCount: 2, startingGold: 3000 }), mapKey: encodeMapKey({ seed: 2026, ...m.mapgen.defaults }, weightKeys(m)) }, players: [
      { id: "A", name: "Anna", factionId: "spire_wardens", color: "#e8545b" },
      { id: "B", name: "Brand", factionId: "foundry_kin", color: "#5b8fd1" },
    ] });

  it("the wardens levy taxes, the foundry kin collect scrap, a building takes 6 rounds, type research costs the special resource", () => {
    let s = s0();
    const landA = Object.values(s.fields).filter((f) => f.ownerId === "A").length;
    const landB = Object.values(s.fields).filter((f) => f.ownerId === "B").length;
    const goldA = s.players.A!.resources.gold!;
    const free = Object.values(s.fields).find((f) => f.ownerId === "A" && f.buildings.length === 0)!;
    s = applyCommand(s, m, "A", { type: "build", fieldId: free.id, buildingId: "scrap_yard" }).state;
    const cost = m.buildings.scrap_yard!.cost.gold ?? 0;
    expect(s.fields[free.id]!.buildings.at(-1)!.roundsLeft).toBeGreaterThanOrEqual(6);
    s = endRound(s, m).state;
    const hideout = m.buildings.capital!.levels!.hideout!.goldPerRound;
    expect(s.players.A!.resources.gold).toBe(goldA - cost + hideout + 10 * landA);
    expect(s.players.B!.resources.faction_resource).toBe(landB);
    const node = Object.keys(Object.values(m.research)[0]!.groups.foundry_kin!.nodes)[0]!;
    const goldB = s.players.B!.resources.gold;
    s.players.B!.resources.faction_resource = 10;
    s = applyCommand(s, m, "B", { type: "research", nodeId: node }).state;
    expect(s.players.B!.resources.faction_resource).toBe(0);
    expect(s.players.B!.resources.gold).toBe(goldB);
  });
});
