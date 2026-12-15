import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { offerMerchant } from "../src/merchant.js";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import { viewRecruitBlocker, viewRecruitRounds } from "../src/view-rules.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

/** A attacks B's field 2,0; C watches from 3,-1 (sees 2,0). A has a recruitment and a merchant. */
function game(): GameState {
  let s = migrateState(fixtureGame({ ap: 20, round: 4 }), mode);
  s.players.C = { ...structuredClone(s.players.B!), id: "C", name: "Cleo", factionId: "dwarfs" };
  s.forces.c1 = { id: "c1", ownerId: "C", name: "Watchers", fieldId: "3,-1", soldiers: [{ id: "cU", kind: "unit", name: "Watch", typeId: "infantry", models: 10, points: 50, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} };
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "cap", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["2,0"]!.ownerId = "B";
  s.forces.b1!.fieldId = "2,0";
  Object.assign(s.players.A!.resources, { population: 40, food: 500, gold: 1000 });
  s = applyCommand(s, mode, "A", { type: "recruit", fieldId: "0,0", siteId: "cap", soldier: { kind: "unit", name: "Pikes", typeId: "infantry", models: 10, points: 150, equipment: [], skills: [] } }).state;
  s = applyCommand(s, mode, "A", { type: "setSupply", forceId: "a1", good: "arrows", on: true }).state;
  s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" }).state;
  s = applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "2,0" }).state;
  s = endRound(s, mode).state;
  offerMerchant(s, mode, "A", [], "C");
  return s;
}

describe("military in views", () => {
  it("shows own rosters, supply and orders; foreign forces only by shape", () => {
    const v = projectFor(game(), mode, "A");
    const own = v.forces.find((f) => f.id === "a1")!;
    expect(own.soldiers).toHaveLength(3);
    expect(own.points).toBeGreaterThan(0);
    expect(own.supply).toEqual({ arrows: { on: true, streak: 0 } });
    expect(own.supplyCost!.arrows).toBeGreaterThan(0);
    const foreign = v.forces.find((f) => f.id === "b1")!;
    expect(foreign.soldiers).toBeNull();
    expect(foreign.points).toBeNull();
    expect(foreign.supply).toBeNull();
    expect(foreign.shape).toBe("square");
    expect(v.me!.recruitments).toHaveLength(1);
    expect(v.me!.merchants).toHaveLength(1);
    expect(v.me!.recruitSites.map((x) => x.siteId)).toEqual(["cap"]);
    expect(v.me!.unitLimits.infantry!.used).toBe(3);
  });

  it("shows the enemy roster of a battle the viewer fights in", () => {
    const v = projectFor(game(), mode, "A");
    const b = v.battles[0]!;
    expect(b.limited).toBe(false);
    expect(b.rosters!.b1!.soldiers.length).toBe(3);
    expect(b.info!.size).toBeDefined();
    expect(b.sides!.map((x) => x.role).sort()).toEqual(["attacker", "defender"]);
  });

  it("tells an onlooker only that a battle happens", () => {
    const s = game();
    const v = projectFor(s, mode, "C");
    expect(v.battles).toEqual([{ id: s.battles[0]!.id, fieldId: "2,0", playerIds: ["B", "A"], limited: true, sides: null, rosters: null, info: null, reports: null, result: null, fates: null, choice: null, choiceNeeded: false, status: "open", neutralPoints: null, neutralKind: null }]);
    expect(JSON.stringify(v)).not.toContain("Pikes");
    for (const f of v.forces.filter((x) => x.ownerId !== "C")) expect(f.soldiers).toBeNull();
  });

  it("gives the host everything", () => {
    const v = projectFor(game(), mode, "host");
    expect(v.battles[0]!.rosters!.a1!.soldiers.length).toBe(3);
    expect(v.forces.every((f) => f.soldiers !== null)).toBe(true);
  });

  it("lets the client check recruitment like the engine", () => {
    const v = projectFor(game(), mode, "A");
    const soldier = { kind: "unit" as const, name: "Pikes", typeId: "infantry", models: 10, points: 350, equipment: [], skills: [] };
    expect(viewRecruitBlocker(v, mode, "0,0", "cap", soldier)).toBe("SITE_BUSY");
    expect(viewRecruitRounds(v, mode, soldier)).toBe(3);
  });

  it("keeps a far-away battle out of the event log unless battles are visible to all", () => {
    const s = game();
    s.players.D = { ...structuredClone(s.players.B!), id: "D", name: "Dorn", factionId: "rats" };
    const v = projectFor(s, mode, "D");
    expect(v.log.some((e) => e.kind === "battle")).toBe(false);
    expect(v.battles).toEqual([]);
    const open = structuredClone(s);
    open.settings.visibleBattles = true;
    expect(projectFor(open, mode, "D").battles).toHaveLength(1);
  });
});
