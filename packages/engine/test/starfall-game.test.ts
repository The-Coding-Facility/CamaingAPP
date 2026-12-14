import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadMode, type ModeData } from "@warforge/modes";
import { describe, expect, it } from "vitest";
import { recruitmentSites } from "../src/army-commands.js";
import { applyCommand } from "../src/commands.js";
import { capitalOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { encodeMapKey, weightKeys } from "../src/mapkey.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import { adjacentIds, fieldDistance } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { settings } from "./helpers.js";

const DIR = join(import.meta.dirname, "..", "..", "..", "modes", "starfall");
const files = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(DIR, f), "utf8")]));
const loaded = loadMode(files);
if (!loaded.ok) throw new Error(JSON.stringify(loaded.errors));
const mode: ModeData = loaded.mode;

const PLAYERS = [
  { id: "A", name: "Anna", factionId: "imperium_1", color: "#e8545b" },
  { id: "B", name: "Brand", factionId: "chaos_1", color: "#5b8fd1" },
  { id: "C", name: "Cleo", factionId: "xenos_1", color: "#4fbf6a" },
];
const game = (over: Parameters<typeof settings>[0] = {}) =>
  createGame({
    mode,
    settings: { ...settings({ playerCount: 3, startingGold: 2000, ...over }), mapKey: encodeMapKey({ seed: 2026, ...mode.mapgen.defaults, hexCount: 30 }, weightKeys(mode)) },
    players: PLAYERS,
  });
const act = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, cmd).state;
const next = (s: GameState) => endRound(s, mode).state;
const unit = (name: string) => ({ kind: "unit" as const, name, typeId: "infantry", models: 10, points: 100, equipment: [], skills: [] });

describe("a Starfall campaign (0.10.0)", () => {
  it("is played on a galaxy of 30 planets joined by routes", () => {
    const s = game();
    expect(s.fieldOrder).toHaveLength(30);
    expect(s.routes!.length).toBeGreaterThanOrEqual(29);
    for (const p of PLAYERS) expect(mode.terrain[s.fields[capitalOf(s, p.id)!.fieldId]!.terrain]!.spawn.allowStart, p.id).toBe(true);
    const v = projectFor(s, mode, "A");
    expect(v.routes!.length).toBeGreaterThan(0);
  });

  it("runs 8 rounds with builds, recruits, a jump to a neutral planet, an operation and food ships", () => {
    let s = game();
    const home = capitalOf(s, "A")!.fieldId;
    s = act(s, "A", { type: "build", fieldId: home, buildingId: "spaceport" });
    s = act(s, "A", { type: "build", fieldId: home, buildingId: "agri_complex" });
    s = act(s, "B", { type: "build", fieldId: capitalOf(s, "B")!.fieldId, buildingId: "industry_complex" });
    s = act(s, "C", { type: "build", fieldId: capitalOf(s, "C")!.fieldId, buildingId: "research_station" });
    const site = recruitmentSites(s, mode, "A")[0]!;
    s = act(s, "A", { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: unit("Line troopers") });
    s = act(s, "A", { type: "startOperation", fieldId: home, operationId: "propaganda_broadcast" });

    let moved = false;
    let shipsOrdered = false;
    for (let r = 0; r < 8; r++) {
      s = next(s);
      const army = Object.values(s.forces).find((f) => f.ownerId === "A" && (f.kind ?? "army") === "army" && f.soldiers.length > 0);
      if (army && !moved) {
        const target = adjacentIds(s, army.fieldId).find((id) => {
          const f = s.fields[id]!;
          return !f.ownerId && mode.terrain[f.terrain]!.passable && !Object.values(s.forces).some((x) => x.fieldId === id);
        });
        if (target) {
          s = act(s, "A", { type: "planMove", forceId: army.id, to: target });
          moved = true;
        }
      }
      if (!shipsOrdered && s.fields[home]!.buildings.some((b) => b.typeId === "spaceport" && !b.roundsLeft)) {
        s = act(s, "A", { type: "buildShips", fieldId: home, count: 2 });
        shipsOrdered = true;
      }
    }
    expect(s.round).toBe(9);
    expect(moved).toBe(true);
    expect(shipsOrdered).toBe(true);
    expect(s.log.some((e) => e.kind === "operationDone" && e.visibleTo?.includes("A") && e.data.operationId === "propaganda_broadcast")).toBe(true);
    expect(s.log.some((e) => e.kind === "shipsBuilt")).toBe(true);
    const army = Object.values(s.forces).find((f) => f.ownerId === "A" && (f.kind ?? "army") === "army");
    expect(fieldDistance(s, home, army!.fieldId)).toBeGreaterThanOrEqual(1);
    expect(s.players.A!.resources.food).toBeGreaterThan(0);
  });

  it("takes one spaceport, one fortification and one spy network per planet", () => {
    let s = game();
    const home = capitalOf(s, "A")!.fieldId;
    s = act(s, "A", { type: "build", fieldId: home, buildingId: "fortification" });
    expect(() => act(s, "A", { type: "build", fieldId: home, buildingId: "fortification" })).toThrow(expect.objectContaining({ code: "ALREADY_BUILT" }));
    s = act(s, "A", { type: "build", fieldId: home, buildingId: "spy_network" });
    expect(() => act(s, "A", { type: "build", fieldId: home, buildingId: "spy_network" })).toThrow(expect.objectContaining({ code: "ALREADY_BUILT" }));
    s = act(s, "A", { type: "build", fieldId: home, buildingId: "spaceport" });
    expect(() => act(s, "A", { type: "build", fieldId: home, buildingId: "spaceport" })).toThrow(expect.objectContaining({ code: "ALREADY_BUILT" }));
  });

  it("starts with a colony ship that founds the capital world by itself", () => {
    let s = game({ startVariant: "wagon" });
    const ship = Object.values(s.forces).find((f) => f.ownerId === "A" && f.kind === "wagon")!;
    expect(ship.name).toBe("Colony ship");
    expect(capitalOf(s, "A")).toBeNull();
    s = next(next(s));
    expect(capitalOf(s, "A")).not.toBeNull();
    expect(s.log.some((e) => e.kind === "capitalFounded" && e.visibleTo?.includes("A") && e.data.auto === true)).toBe(true);
  });
});
