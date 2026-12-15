import { describe, expect, it } from "vitest";
import { battleInfo } from "../src/battle.js";
import { applyCommand } from "../src/commands.js";
import { capitalOf } from "../src/economy.js";
import { createGame } from "../src/game.js";
import { encodeMapKey, weightKeys } from "../src/mapkey.js";
import { projectFor } from "../src/project.js";
import { modeSummary } from "../src/summary.js";
import { adjacentIds } from "../src/topology.js";
import type { GameState } from "../src/types.js";
import { viewFoundBlocker, viewOperationBlocker, viewShipsBlocker } from "../src/view-rules.js";
import { crowns, settings, starfall } from "./helpers.js";

const mode = starfall();
const PLAYERS = [
  { id: "A", name: "Anna", factionId: "imperium_1", color: "#e8545b" },
  { id: "B", name: "Brand", factionId: "chaos_1", color: "#5b8fd1" },
];
const game = (over: Parameters<typeof settings>[0] = {}) =>
  createGame({ mode, settings: { ...settings({ playerCount: 2, startingGold: 3000, ...over }), mapKey: encodeMapKey({ seed: 77, ...mode.mapgen.defaults, hexCount: 24 }, weightKeys(mode)) }, players: PLAYERS });
const act = (s: GameState, pid: string, cmd: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, cmd).state;

describe("view rules for Starfall (0.10.0)", () => {
  it("tells whether an operation can start on a planet", () => {
    let s = game();
    const home = capitalOf(s, "A")!.fieldId;
    const neutral = adjacentIds(s, home).find((id) => !s.fields[id]!.ownerId)!;
    expect(viewOperationBlocker(projectFor(s, mode, "A"), mode, home, "propaganda_broadcast")).toBeNull();
    expect(viewOperationBlocker(projectFor(s, mode, "A"), mode, neutral, "propaganda_broadcast")).toBe("NOT_YOUR_FIELD");
    expect(viewOperationBlocker(projectFor(s, mode, "A"), mode, home, "terraforming")).toBe("RESEARCH_REQUIRED");
    s = act(s, "A", { type: "startOperation", fieldId: home, operationId: "propaganda_broadcast" });
    expect(viewOperationBlocker(projectFor(s, mode, "A"), mode, home, "recruitment_drive")).toBe("BUSY");
  });

  it("tells whether food ships can be built on a planet", () => {
    const s = game();
    const home = capitalOf(s, "A")!.fieldId;
    expect(viewShipsBlocker(projectFor(s, mode, "A"), mode, home, 1)).toBe("NO_SHIPYARD");
    s.fields[home]!.buildings.push({ id: "port", typeId: "spaceport", extensions: [] });
    expect(viewShipsBlocker(projectFor(s, mode, "A"), mode, home, 2)).toBeNull();
    expect(viewShipsBlocker(projectFor(s, mode, "A"), mode, home, 0)).toBe("BAD_COUNT");
  });

  it("tells where the colony ship may found the capital", () => {
    const s = game({ startVariant: "wagon" });
    const ship = Object.values(s.forces).find((f) => f.ownerId === "A" && f.kind === "wagon")!;
    const view = projectFor(s, mode, "A");
    const free = adjacentIds(s, ship.fieldId).find((id) => mode.terrain[s.fields[id]!.terrain]!.claimable && !s.fields[id]!.camp && !Object.values(s.forces).some((f) => f.fieldId === id));
    if (mode.terrain[s.fields[ship.fieldId]!.terrain]!.claimable) expect(viewFoundBlocker(view, mode, ship.fieldId)).toBeNull();
    if (free) expect(viewFoundBlocker(view, mode, free)).toBeNull();
    s.fields[ship.fieldId]!.ownerId = "B";
    expect(viewFoundBlocker(projectFor(s, mode, "A"), mode, ship.fieldId)).toBe("CANNOT_FOUND");
  });

  it("shows the battle record apart from the morale of buildings", () => {
    const s = game();
    s.players.A!.moraleRecord = 3;
    s.fields[capitalOf(s, "A")!.fieldId]!.buildings.push({ id: "shrine", typeId: "relic_shrine", extensions: [] });
    const me = projectFor(s, mode, "A").me!;
    expect(me.morale).toBe(5);
    expect(me.moraleRecord).toBe(3);
    expect(projectFor(s, crowns(), "A").me!.morale).toBeNull();
  });

  it("names the morale part of a side's tactical advantage", () => {
    const s = game();
    s.players.A!.moraleRecord = 10;
    const home = capitalOf(s, "A")!.fieldId;
    const battle = { id: "x1", round: 1, fieldId: home, sides: [{ playerId: "A", role: "defender", forceIds: [], from: [], points: 100 }, { playerId: "B", role: "attacker", forceIds: [], from: [], points: 100 }], reports: {}, fates: {}, status: "open" } as unknown as GameState["battles"][number];
    const info = battleInfo(s, mode, battle);
    expect(info.advantage.A!.morale).toBe(2);
    expect(info.advantage.B!.morale).toBe(0);
  });

  it("offers the wagon start in the mode summary", () => {
    expect(modeSummary(mode).wagon).toEqual({ goldBonusPct: 50, settleRounds: 2 });
    expect(modeSummary(crowns()).wagon).toEqual({ goldBonusPct: 50, settleRounds: 2 });
  });
});
