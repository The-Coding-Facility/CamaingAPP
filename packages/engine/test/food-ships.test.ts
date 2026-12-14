import { describe, expect, it } from "vitest";
import type { ModeData } from "@warforge/modes";
import { applyCommand } from "../src/commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import { endRound } from "../src/round.js";
import { forceFoodNeed, isSupplied } from "../src/supply-ships.js";
import type { GameState, Soldier } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

/** Crowns and Blades plus food ships and a spaceport (the Starfall capabilities). */
function shipMode(): ModeData {
  const m = structuredClone(crowns());
  m.units.foodShips = { capacity: 50, cost: { gold: 20, wood: 10 }, shrinkPct: 10 };
  m.buildings.spaceport = { name: { en: "Spaceport", de: "Raumhafen" }, keywords: [], cost: {}, upkeep: {}, buildTime: 0, requires: null, extensions: {}, slot: false, effect: { shipyard: true } } as never;
  return m;
}
const mode = shipMode();
const unit = (id: string, models = 20, points = 200): Soldier => ({ id, kind: "unit", name: id, typeId: "infantry", models, points, equipment: [], skills: [], wounds: [] });
const act = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3], m = mode) => applyCommand(s, m, pid, cmd).state;
const next = (s: GameState, m = mode) => endRound(s, m).state;
const convoysOf = (s: GameState, pid: string) => Object.values(s.forces).filter((f) => f.ownerId === pid && f.kind === "convoy");

/** A's capital 0,0 has a spaceport; B also owns 2,0 (hostile land next to A). */
function game(prepare?: (s: GameState) => void): GameState {
  return realmGame((st) => {
    st.fields["0,0"]!.buildings.push({ id: "sp1", typeId: "spaceport", extensions: [] });
    st.fields["2,0"]!.ownerId = "B";
    st.players.A!.resources.food = 500;
    st.players.A!.resources.population = 60;
    st.forces.a1!.soldiers = [unit("u1")];
    prepare?.(st);
  });
}

describe("food ships (0.10.0)", () => {
  it("are built at a shipyard and appear next round, loaded", () => {
    expect(() => act(game(), "A", { type: "buildShips", fieldId: "1,0", count: 1 })).toThrow(expect.objectContaining({ code: "NO_SHIPYARD" }));
    let s = act(game(), "A", { type: "buildShips", fieldId: "0,0", count: 2 });
    expect(s.players.A!.resources.gold).toBe(1000 - 40);
    expect(s.players.A!.resources.wood).toBe(100 - 20);
    expect(convoysOf(s, "A")).toEqual([]);
    const food = s.players.A!.resources.food!;
    s = next(s);
    const [c] = convoysOf(s, "A");
    expect(c).toMatchObject({ fieldId: "0,0", ships: 2, cargo: 100, soldiers: [] });
    expect(s.players.A!.resources.food).toBeLessThanOrEqual(food - 100);
    expect(s.log.some((e) => e.kind === "shipsBuilt")).toBe(true);
  });

  it("hands ships with their cargo from a convoy to an army and back", () => {
    let s = next(act(game(), "A", { type: "buildShips", fieldId: "0,0", count: 2 }));
    const c = convoysOf(s, "A")[0]!;
    s = act(s, "A", { type: "transferShips", fromForceId: c.id, toForceId: "a1", count: 1 });
    expect(s.forces.a1).toMatchObject({ ships: 1, cargo: 50 });
    expect(s.forces[c.id]).toMatchObject({ ships: 1, cargo: 50 });
    s = act(s, "A", { type: "transferShips", fromForceId: c.id, toForceId: "a1", count: 1 });
    expect(s.forces[c.id]).toBeUndefined();
    s = act(s, "A", { type: "transferShips", fromForceId: "a1", count: 1 });
    expect(convoysOf(s, "A")[0]).toMatchObject({ ships: 1, cargo: 50, fieldId: "0,0" });
    expect(() => act(s, "A", { type: "transferShips", fromForceId: "a1", toForceId: "b1", count: 1 })).toThrow();
  });

  it("feeds armies everywhere except in hostile land", () => {
    const s = game((st) => st.diplomacy.treaties.push({ id: "t", kind: "alliance", parties: ["A", "C"], since: 1, endsRound: null }));
    expect(isSupplied(s, mode, "A", "0,0")).toBe(true);
    expect(isSupplied(s, mode, "A", "-1,0")).toBe(true);
    expect(isSupplied(s, mode, "A", "2,0")).toBe(false);
  });

  it("lets an army in hostile land eat from its ships, and shrink without them", () => {
    let s = game((st) => {
      st.forces.a1!.fieldId = "2,0";
      st.forces.a1!.ships = 1;
      st.forces.a1!.cargo = 50;
      st.forces.b1!.fieldId = "3,0";
    });
    const need = forceFoodNeed(mode, s.forces.a1!);
    expect(need).toBeGreaterThan(0);
    s = next(s);
    expect(s.forces.a1!.cargo).toBe(50 - need);
    expect(s.forces.a1!.soldiers[0]!.models).toBe(20);
    s = structuredClone(s);
    s.forces.a1!.cargo = 0;
    s = next(s);
    expect(s.forces.a1!.soldiers[0]).toMatchObject({ models: 18, points: 180 });
    expect(s.log.some((e) => e.kind === "armyStarving" && e.data.forceId === "a1")).toBe(true);
  });

  it("refills ships on supplied fields from the realm's food", () => {
    let s = game((st) => Object.assign(st.forces.a1!, { ships: 2, cargo: 0 }));
    s = next(s);
    expect(s.forces.a1!.cargo).toBe(100);
  });

  it("loses a lone convoy to hostile soldiers, without a battle", () => {
    let s = next(act(game(), "A", { type: "buildShips", fieldId: "0,0", count: 1 }));
    const c = convoysOf(s, "A")[0]!;
    s = structuredClone(s);
    s.forces[c.id]!.fieldId = "2,0";
    s.forces.b1!.fieldId = "3,0";
    s = act(s, "A", { type: "planMove", forceId: c.id, to: "3,0" });
    s = next(s);
    expect(s.battles).toEqual([]);
    expect(s.forces[c.id]).toBeUndefined();
    expect(s.log.some((e) => e.kind === "convoyIntercepted" && e.data.forceId === c.id)).toBe(true);
  });

  it("keeps a force with ships as a convoy when its last soldier leaves", () => {
    let s = game((st) => Object.assign(st.forces.a1!, { ships: 1, cargo: 50 }));
    s = applyHostCommand(s, mode, { type: "removeSoldier", forceId: "a1", soldierId: "u1" }).state;
    expect(s.forces.a1).toMatchObject({ kind: "convoy", ships: 1 });
  });

  it("changes nothing in modes without food ships", () => {
    let s = game((st) => (st.forces.a1!.fieldId = "2,0"));
    s = next(s, crowns());
    expect(s.forces.a1!.soldiers[0]!.models).toBe(20);
    expect(() => act(game(), "A", { type: "buildShips", fieldId: "0,0", count: 1 }, crowns())).toThrow(expect.objectContaining({ code: "NO_FOOD_SHIPS" }));
  });
});
