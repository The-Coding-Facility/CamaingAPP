import type { ModeData } from "@warforge/modes";
import { describe, expect, it } from "vitest";
import { recruitmentSites } from "../src/army-commands.js";
import { applyCommand } from "../src/commands.js";
import { capitalOf, economyOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import { adjacentIds } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame, settings } from "./helpers.js";

/** Crowns and Blades stripped to one resource (0.11.0): no food, population, prestige, research points, settlement. */
function lean(): ModeData {
  const m = structuredClone(crowns());
  for (const id of ["food", "population", "prestige", "research_points"]) delete m.resources[id];
  delete m.buildings.settlement;
  m.rules.research = { currency: "gold" };
  m.rules.claim.prestige = 0;
  for (const level of Object.values(m.buildings.capital!.levels!)) level.goldPerRound = 50;
  return m;
}
const PLAYERS = [
  { id: "A", name: "Anna", factionId: Object.keys(crowns().factions)[0]!, color: "#e8545b" },
  { id: "B", name: "Brand", factionId: Object.keys(crowns().factions)[1]!, color: "#5b8fd1" },
];
const DROPPED = ["food", "population", "prestige", "research_points"];
const onlyModeResources = (mode: ModeData, resources: Record<string, number>) => Object.keys(resources).filter((k) => !mode.resources[k]);
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return null;
};
const unit = { kind: "unit" as const, name: "Gangers", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [] };

describe("a mode with Credits only (0.11.0)", () => {
  it("claims a field without building anything on it", () => {
    const mode = lean();
    const g = fixtureGame();
    g.fields["0,0"]!.controlBy.A = 100;
    const s = applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }).state;
    expect(s.fields["0,0"]!.ownerId).toBe("A");
    expect(s.fields["0,0"]!.buildings).toEqual([]);
  });

  it("runs rounds without food, population, prestige or research points ever appearing", () => {
    const mode = lean();
    let s = createGame({ mode, settings: settings({ playerCount: 2, startingGold: 1000 }), players: PLAYERS });
    for (const p of Object.values(s.players)) expect(onlyModeResources(mode, p.resources)).toEqual([]);
    for (let i = 0; i < 3; i++) s = endRound(s, mode).state;
    expect(s.round).toBe(4);
    for (const p of Object.values(s.players)) expect(onlyModeResources(mode, p.resources)).toEqual([]);
  });

  it("drops a resource the mode does not have as soon as something hands it out", () => {
    const mode = lean();
    const s = createGame({ mode, settings: settings({ playerCount: 2 }), players: PLAYERS });
    s.players.A!.resources.prestige = 5;
    const after = applyCommand(s, mode, "A", { type: "setReady", ready: true }).state;
    expect(after.players.A!.resources.prestige).toBeUndefined();
  });

  it("recruits without population", () => {
    const mode = lean();
    const s = createGame({ mode, settings: settings({ playerCount: 2, startingGold: 1000 }), players: PLAYERS });
    const site = recruitmentSites(s, mode, "A")[0]!;
    const after = applyCommand(s, mode, "A", { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: unit }).state;
    expect(after.players.A!.resources.gold).toBe(900);
  });

  it("pays research with Credits", () => {
    const mode = lean();
    const s = createGame({ mode, settings: settings({ playerCount: 2, startingGold: 1000 }), players: PLAYERS });
    const tier = Object.values(mode.research).find((t) => t.requires === Object.keys(mode.buildings.capital!.levels!)[0])!;
    const [nodeId, node] = Object.entries(Object.values(tier.groups)[0]!.nodes)[0]!;
    const after = applyCommand(s, mode, "A", { type: "research", nodeId }).state;
    expect(after.players.A!.resources.gold).toBe(1000 - node.cost);
    expect(after.players.A!.research.pending).toContain(nodeId);
  });

  it("shows only the mode's resources and no population, and pays the capital's Credits", () => {
    const mode = lean();
    const s = createGame({ mode, settings: settings({ playerCount: 2 }), players: PLAYERS });
    const me = projectFor(s, mode, "A").me!;
    expect(DROPPED.filter((id) => id in me.resources)).toEqual([]);
    const capital = economyOf(s, mode, "A").perRound.gold!.in.find((f) => f.label === "capital");
    expect(capital).toMatchObject({ amount: 50, fieldId: capitalOf(s, "A")!.fieldId });
    expect(DROPPED.filter((id) => economyOf(s, mode, "A").perRound[id])).toEqual([]);
  });

  it("keeps Crowns and Blades as it was", () => {
    const mode = crowns();
    const g: GameState = fixtureGame();
    g.fields["0,0"]!.controlBy.A = 100;
    g.players.A!.resources.prestige = 5;
    expect(applyCommand(g, mode, "A", { type: "claimField", fieldId: "0,0" }).state.fields["0,0"]!.buildings).toMatchObject([{ typeId: "settlement" }]);
  });

  it("refuses every diplomacy command when the mode has no diplomacy", () => {
    const mode = lean();
    mode.diplomacy.enabled = false;
    const s = createGame({ mode, settings: settings({ playerCount: 2, startingGold: 1000 }), players: PLAYERS });
    const cmds = [
      { type: "proposeTreaty", to: "B", kind: "non_aggression" },
      { type: "sendResources", to: "B", resources: { gold: 10 } },
      { type: "openNegotiations", with: "B" },
    ];
    for (const c of cmds) expect(code(() => applyCommand(s, mode, "A", c as never)), c.type).toBe("DIPLOMACY_OFF");
  });

  it("starts each realm with its capital and a few neighbouring fields when the mode says so", () => {
    const mode = lean();
    mode.rules.start.territory = 2;
    const s = createGame({ mode, settings: settings({ playerCount: 2 }), players: PLAYERS });
    for (const p of PLAYERS) {
      const home = capitalOf(s, p.id)!.fieldId;
      const owned = s.fieldOrder.filter((id) => s.fields[id]!.ownerId === p.id);
      expect(owned, p.id).toHaveLength(3);
      for (const id of owned.filter((id) => id !== home)) {
        expect(adjacentIds(s, home)).toContain(id);
        expect(mode.terrain[s.fields[id]!.terrain]!.claimable).toBe(true);
        expect(s.fields[id]!.buildings).toEqual([]);
        expect(s.fields[id]!.controlBy[p.id]).toBe(100);
      }
    }
    const plain = createGame({ mode: lean(), settings: settings({ playerCount: 2 }), players: PLAYERS });
    expect(plain.fieldOrder.filter((id) => plain.fields[id]!.ownerId === "A")).toHaveLength(1);
  });
});
