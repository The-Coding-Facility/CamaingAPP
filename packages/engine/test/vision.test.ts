import { describe, expect, it } from "vitest";
import { createGame } from "../src/game.js";
import { visibleFieldIds } from "../src/vision.js";
import { projectFor } from "../src/project.js";
import { distance } from "../src/hex.js";
import type { GameState } from "../src/types.js";
import { PLAYERS, armedCrowns, settings } from "./helpers.js";

const mode = armedCrowns();
const capitalOf = (g: GameState, id: string) => Object.values(g.fields).find((f) => f.ownerId === id && f.buildings.some((b) => b.typeId === "capital"))!;

/** A copy of the game where player A has a lone unit (no character) on a far field and nothing else. */
function loneUnitGame(): { game: GameState; fieldId: string } {
  const game = structuredClone(createGame({ mode, settings: settings(), players: PLAYERS }));
  const cap = capitalOf(game, "A");
  const far = Object.values(game.fields).find((f) => distance(f, cap) === 6)!;
  for (const f of Object.values(game.forces)) if (f.ownerId === "A") delete game.forces[f.id];
  for (const f of Object.values(game.fields)) if (f.ownerId === "A") f.ownerId = null;
  game.forces.lone = { id: "lone", ownerId: "A", name: "Scouts", fieldId: far.id, soldiers: [{ id: "s-lone", kind: "unit", name: "Scouts", typeId: "infantry", models: 10, points: 50, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} };
  return { game, fieldId: far.id };
}

describe("vision", () => {
  it("lets a lone unit see 1 field far", () => {
    const { game, fieldId } = loneUnitGame();
    const center = game.fields[fieldId]!;
    const seen = visibleFieldIds(game, mode, "A");
    for (const f of Object.values(game.fields)) expect(seen.has(f.id)).toBe(distance(f, center) <= 1);
  });
  it("lets an army (with a character) see 2 fields far", () => {
    const { game, fieldId } = loneUnitGame();
    game.forces.lone!.soldiers.push({ id: "s-cap", kind: "character", name: "Scout captain", typeId: "infantry", models: 1, points: 40, equipment: [], skills: [], wounds: [] });
    const center = game.fields[fieldId]!;
    const seen = visibleFieldIds(game, mode, "A");
    for (const f of Object.values(game.fields)) expect(seen.has(f.id)).toBe(distance(f, center) <= 2);
  });
  it("shows everything when fog of war is off", () => {
    const game = createGame({ mode, settings: settings({ fogOfWar: false }), players: PLAYERS });
    expect(visibleFieldIds(game, mode, "A").size).toBe(Object.keys(game.fields).length);
  });
});

describe("projectFor", () => {
  const game = createGame({ mode, settings: settings(), players: PLAYERS });

  it("never leaks foreign forces out of sight, foreign resources or plans", () => {
    const view = projectFor(game, mode, "A");
    const json = JSON.stringify(view);
    const capA = capitalOf(game, "A");
    const farPlayers = PLAYERS.filter((p) => p.id !== "A" && distance(capitalOf(game, p.id), capA) > 2);
    expect(farPlayers.length).toBeGreaterThan(0);
    for (const p of farPlayers) for (const f of Object.values(game.forces).filter((x) => x.ownerId === p.id)) expect(json).not.toContain(`"${f.id}"`);
    expect(view.me!.id).toBe("A");
    for (const p of view.players.filter((x) => x.id !== "A")) expect(p.resources).toBeNull();
    for (const f of view.forces.filter((x) => x.ownerId !== "A")) expect(f.plannedPath).toBeNull();
  });
  it("hides terrain of unexplored fields", () => {
    const view = projectFor(game, mode, "A");
    const unexplored = view.fields.filter((f) => f.visibility === "unexplored");
    expect(unexplored.length).toBeGreaterThan(0);
    for (const f of unexplored) {
      expect(f.terrain).toBe("unknown");
      expect(f.ownerId).toBe("unknown");
    }
  });
  it("shows the host every force", () => {
    const view = projectFor(game, mode, "host");
    expect(view.isHost).toBe(true);
    expect(view.forces).toHaveLength(Object.keys(game.forces).length);
    expect(view.fields.every((f) => f.visibility === "visible")).toBe(true);
  });
  it("draws a character with units as a square", () => {
    const view = projectFor(game, mode, "A");
    expect(view.forces.find((f) => f.ownerId === "A")!.shape).toBe("square");
  });
});
