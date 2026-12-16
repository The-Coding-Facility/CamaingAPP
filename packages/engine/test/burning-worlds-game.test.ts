import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadMode, type ModeData } from "@warforge/modes";
import { describe, expect, it } from "vitest";
import { recruitmentSites } from "../src/army-commands.js";
import { applyCommand } from "../src/commands.js";
import { capitalOf, economyOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { applyHostCommand } from "../src/host-commands.js";
import { encodeMapKey, weightKeys } from "../src/mapkey.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import { adjacentIds } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { settings } from "./helpers.js";

// 0.13.0: these rules are Burning Worlds 0.1.0 (archived; it still plays unchanged). 0.2.0: burning-worlds-020.test.ts.
const DIR = join(import.meta.dirname, "..", "..", "..", "modes", "burning-worlds", "versions", "0.1.0");
const files = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(DIR, f), "utf8")]));
const loaded = loadMode(files);
if (!loaded.ok) throw new Error(JSON.stringify(loaded.errors));
const mode: ModeData = loaded.mode;

const PLAYERS = [
  { id: "A", name: "Anna", factionId: "gang_1", color: "#e8545b" },
  { id: "B", name: "Brand", factionId: "gang_2", color: "#5b8fd1" },
  { id: "C", name: "Cleo", factionId: "gang_3", color: "#4fbf6a" },
];
const game = (seed = 2026, gold = 1000) =>
  createGame({
    mode,
    settings: { ...settings({ playerCount: 3, startingGold: gold }), mapKey: encodeMapKey({ seed, ...mode.mapgen.defaults }, weightKeys(mode)) },
    players: PLAYERS,
  });
const act = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, cmd).state;
const next = (s: GameState) => endRound(s, mode).state;
const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return null;
};
const owned = (s: GameState, pid: string) => s.fieldOrder.filter((id) => s.fields[id]!.ownerId === pid);
const fighters = (name: string) => ({ kind: "unit" as const, name, typeId: "infantry", models: 5, points: 150, equipment: [], skills: [] });

describe("a Burning Worlds 0.1.0 campaign (0.11.0)", () => {
  it("starts every gang with its hideout and two empty territories joined to it", () => {
    for (const seed of [1, 2026, 77, 4242]) {
      const s = game(seed);
      for (const p of PLAYERS) {
        const land = owned(s, p.id);
        expect(land, `${seed} ${p.id}`).toHaveLength(3);
        for (const id of land) expect(land.some((o) => o !== id && adjacentIds(s, o).includes(id)), `${seed} ${id}`).toBe(true);
      }
    }
    const s = game();
    for (const p of PLAYERS) {
      const home = capitalOf(s, p.id)!.fieldId;
      expect(s.fields[home]!.buildings.map((b) => b.typeId)).toEqual(["capital"]);
      expect(s.players[p.id]!.resources).toEqual({ gold: 1000 });
    }
  });

  it("allows one building per territory: the hideout fills its own", () => {
    const s = game();
    const home = capitalOf(s, "A")!.fieldId;
    expect(code(() => act(s, "A", { type: "build", fieldId: home, buildingId: "scrap_yard" }))).toBe("NO_SLOT");
    const field = owned(s, "A").find((id) => id !== home)!;
    const built = act(s, "A", { type: "build", fieldId: field, buildingId: "scrap_yard" });
    expect(built.players.A!.resources.gold).toBe(850);
    expect(code(() => act(built, "A", { type: "build", fieldId: field, buildingId: "dive_bar" }))).toBe("NO_SLOT");
  });

  it("runs 8 rounds with builds, research in Credits, a hideout upgrade, recruits, moves and claims", () => {
    let s = game(2026, 2000);
    const home = capitalOf(s, "A")!.fieldId;
    const [f1, f2] = owned(s, "A").filter((id) => id !== home);
    s = act(s, "A", { type: "build", fieldId: f1!, buildingId: "dive_bar" });
    s = act(s, "A", { type: "build", fieldId: f2!, buildingId: "arena" });
    s = act(s, "A", { type: "research", nodeId: "t1_d" });
    expect(s.players.A!.resources.gold).toBe(2000 - 200 - 300 - 300);
    const site = recruitmentSites(s, mode, "A")[0]!;
    s = act(s, "A", { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: fighters("Iron Rats") });
    s = act(s, "B", { type: "build", fieldId: owned(s, "B").find((id) => id !== capitalOf(s, "B")!.fieldId)!, buildingId: "scrap_yard" });

    let upgraded = false;
    let moved = false;
    let claimed = false;
    for (let r = 0; r < 8; r++) {
      s = next(s);
      if (!upgraded && s.players.A!.research.done.includes("t1_d") && s.players.A!.resources.gold! >= 600) {
        s = act(s, "A", { type: "upgradeCapital", level: "fortified_hideout" });
        upgraded = true;
      }
      const crew = Object.values(s.forces).find((f) => f.ownerId === "A" && f.soldiers.length > 0);
      if (crew && !moved) {
        const target = adjacentIds(s, crew.fieldId).find((id) => {
          const f = s.fields[id]!;
          return (!f.ownerId || f.ownerId === "A") && mode.terrain[f.terrain]!.passable && !Object.values(s.forces).some((x) => x.fieldId === id);
        });
        if (target) {
          s = act(s, "A", { type: "planMove", forceId: crew.id, to: target });
          moved = true;
        }
      }
      const claimable = s.fieldOrder.find((id) => !s.fields[id]!.ownerId && (s.fields[id]!.controlBy.A ?? 0) >= 100);
      if (!claimed && claimable && s.players.A!.ap >= 1) {
        s = act(s, "A", { type: "claimField", fieldId: claimable });
        expect(s.fields[claimable]!.buildings).toEqual([]);
        claimed = true;
      }
      for (const p of Object.values(s.players)) expect(Object.keys(p.resources), `round ${s.round} ${p.id}`).toEqual(["gold"]);
    }
    expect(s.round).toBe(9);
    expect({ upgraded, moved, claimed }).toEqual({ upgraded: true, moved: true, claimed: true });
    expect(capitalOf(s, "A")!.inst.level).toBe("fortified_hideout");
    expect(s.players.A!.research.done).toContain("t1_d");
    expect(economyOf(s, mode, "A").perRound.gold!.in.find((f) => f.label === "capital")!.amount).toBe(100);
    const view = projectFor(s, mode, "A");
    expect(Object.keys(view.me!.resources)).toEqual(["gold"]);
    expect(view.players.find((p) => p.id === "A")!.population).toBeNull();
  });

  it("refuses diplomacy, also when the host proposes a treaty", () => {
    expect(code(() => act(game(), "A", { type: "proposeTreaty", to: "B", kind: "non_aggression" }))).toBe("DIPLOMACY_OFF");
    expect(code(() => applyHostCommand(game(), mode, { type: "createOffer", from: "A", to: "B", kind: "non_aggression" }))).toBe("DIPLOMACY_OFF");
  });
});
