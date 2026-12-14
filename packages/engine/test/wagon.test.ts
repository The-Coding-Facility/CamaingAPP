import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { capitalOf, economyOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import { adjacentIds } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { crowns, PLAYERS, settings } from "./helpers.js";

const mode = crowns();
const wagonGame = () => createGame({ mode, settings: settings({ startVariant: "wagon", startingGold: 500 }, { seed: 4242, hexCount: 60 }), players: PLAYERS.slice(0, 2) });
const wagonOf = (s: GameState, pid: string) => Object.values(s.forces).find((f) => f.ownerId === pid && f.kind === "wagon")!;
const next = (s: GameState) => endRound(s, mode).state;
const act = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, cmd).state;
/** A free claimable neighbour of the wagon (passable, unowned, no camp). */
function freeNeighbour(s: GameState, pid: string): string {
  const w = wagonOf(s, pid);
  return adjacentIds(s, w.fieldId).find((id) => {
    const f = s.fields[id]!;
    const t = mode.terrain[f.terrain]!;
    return t.passable && t.claimable && !f.ownerId && !f.camp && !Object.values(s.forces).some((x) => x.fieldId === id);
  })!;
}

describe("wagon start (0.10.0)", () => {
  it("starts with a wagon instead of a capital and +50 % gold", () => {
    const s = wagonGame();
    for (const p of ["A", "B"]) {
      expect(capitalOf(s, p)).toBeNull();
      const w = wagonOf(s, p);
      expect(w.soldiers).toEqual([]);
      expect(s.fields[w.fieldId]!.ownerId).toBeNull();
      expect(s.players[p]!.resources.gold).toBe(750);
    }
    expect(Object.values(s.fields).some((f) => f.ownerId)).toBe(false);
    expect(s.version).toBe(8);
  });

  it("founds the capital where the player says", () => {
    let s = wagonGame();
    const to = freeNeighbour(s, "A");
    s = act(s, "A", { type: "planMove", forceId: wagonOf(s, "A").id, to });
    s = next(s);
    expect(wagonOf(s, "A").fieldId).toBe(to);
    const prestige = s.players.A!.resources.prestige!;
    s = act(s, "A", { type: "foundCapital", forceId: wagonOf(s, "A").id });
    const cap = capitalOf(s, "A")!;
    expect(cap.fieldId).toBe(to);
    expect(cap.inst.level).toBe(Object.keys(mode.buildings.capital!.levels!)[0]);
    expect(s.fields[to]!.ownerId).toBe("A");
    expect(s.fields[to]!.controlBy.A).toBe(100);
    expect(s.players.A!.resources.prestige).toBe(prestige + mode.rules.start.wagon!.foundPrestige);
    expect(wagonOf(s, "A")).toBeUndefined();
    expect(s.log.some((e) => e.kind === "capitalFounded" && e.data.fieldId === to)).toBe(true);
  });

  it("refuses to found on land that cannot be claimed or belongs to someone", () => {
    let s = wagonGame();
    const w = wagonOf(s, "A");
    s = structuredClone(s);
    s.fields[w.fieldId]!.ownerId = "B";
    expect(() => act(s, "A", { type: "foundCapital", forceId: w.id })).toThrow(expect.objectContaining({ code: "CANNOT_FOUND" }));
    s.fields[w.fieldId]!.ownerId = null;
    s.fields[w.fieldId]!.terrain = "high_mountains";
    expect(() => act(s, "A", { type: "foundCapital", forceId: w.id })).toThrow(expect.objectContaining({ code: "CANNOT_FOUND" }));
  });

  it("keeps the wagon out of foreign land and away from foreign forces", () => {
    let s = wagonGame();
    const to = freeNeighbour(s, "A");
    s = structuredClone(s);
    s.fields[to]!.ownerId = "B";
    expect(() => act(s, "A", { type: "planMove", forceId: wagonOf(s, "A").id, to })).toThrow(expect.objectContaining({ code: "WAGON_BLOCKED" }));
    s.fields[to]!.ownerId = null;
    wagonOf(s, "B").fieldId = to;
    expect(() => act(s, "A", { type: "planMove", forceId: wagonOf(s, "A").id, to })).toThrow(expect.objectContaining({ code: "WAGON_BLOCKED" }));
  });

  it("founds by itself at the end of the last wagon round", () => {
    let s = wagonGame();
    const rounds = mode.rules.start.wagon!.settleRounds;
    for (let r = 1; r < rounds; r++) s = next(s);
    expect(capitalOf(s, "A")).toBeNull();
    const at = wagonOf(s, "A").fieldId;
    s = next(s);
    expect(capitalOf(s, "A")!.fieldId).toBe(at);
    expect(capitalOf(s, "B")).not.toBeNull();
    expect(s.log.some((e) => e.kind === "capitalFounded" && e.data.auto === true)).toBe(true);
  });

  it("moves to the nearest allowed field when its own field cannot hold a capital", () => {
    let s = wagonGame();
    const rounds = mode.rules.start.wagon!.settleRounds;
    for (let r = 1; r < rounds; r++) s = next(s);
    s = structuredClone(s);
    const at = wagonOf(s, "A").fieldId;
    s.fields[at]!.terrain = "high_mountains";
    s = next(s);
    const cap = capitalOf(s, "A")!;
    expect(cap.fieldId).not.toBe(at);
    expect(adjacentIds(s, at)).toContain(cap.fieldId);
  });

  it("plays the wagon rounds without a capital", () => {
    let s = wagonGame();
    expect(economyOf(s, mode, "A").perRound.food).toBeDefined();
    expect(() => act(s, "A", { type: "upgradeCapital", level: "castle" })).toThrow();
    expect(projectFor(s, mode, "A").me!.capitalLevel).toBeNull();
    s = next(s);
    expect(s.round).toBe(2);
    expect(s.players.A!.eliminated).toBe(false);
  });

  it("is never part of a battle", () => {
    let s = wagonGame();
    s = structuredClone(s);
    const w = wagonOf(s, "B");
    const a1 = { id: "a-army", ownerId: "A", name: "Host", fieldId: adjacentIds(s, w.fieldId)[0]!, soldiers: [{ id: "x1", kind: "unit" as const, name: "Spears", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] }], plannedPath: [w.fieldId], movesThisRound: 1, supply: {} };
    s.forces[a1.id] = a1;
    s = next(s);
    expect(s.battles).toEqual([]);
    expect(s.log.some((e) => e.kind === "unitDisbanded")).toBe(false);
    expect(s.forces["a-army"]!.fieldId).toBe(w.fieldId);
  });

  it("leaves the castle start as it was", () => {
    const s = createGame({ mode, settings: settings(), players: PLAYERS.slice(0, 2) });
    expect(capitalOf(s, "A")!.inst.level).toBe("fortified_city");
    expect(Object.values(s.forces).some((f) => f.kind === "wagon")).toBe(false);
  });

  it("migrates a v7 save to v8", () => {
    const s = structuredClone(createGame({ mode, settings: settings(), players: PLAYERS.slice(0, 2) })) as GameState & { version: number };
    s.version = 7;
    expect(migrateState(s as GameState, mode).version).toBe(8);
  });
});
