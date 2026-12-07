import { describe, expect, it } from "vitest";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

const mode = crowns();

function game(): GameState {
  const s = migrateState(fixtureGame(), mode);
  s.fields["0,0"]!.ownerId = "A";
  s.fields["0,0"]!.buildings = [{ id: "capA", typeId: "capital", level: "fortified_city", extensions: [] }];
  s.fields["1,0"]!.ownerId = "A";
  s.fields["1,0"]!.buildings = [
    { id: "setA", typeId: "settlement", extensions: ["housing"], off: ["housing"] },
    { id: "farmA", typeId: "farm", extensions: [], roundsLeft: 1 },
  ];
  s.fields["2,0"]!.ownerId = "B";
  s.fields["2,0"]!.buildings = [
    { id: "setB", typeId: "settlement", extensions: ["market"], off: ["market"], pendingExtensions: [{ id: "housing", roundsLeft: 1 }] },
    { id: "farmB", typeId: "farm", extensions: [], roundsLeft: 1 },
  ];
  s.players.B!.research = { done: ["f1_a"], pending: ["f1_e"] };
  s.players.B!.resources.gold = 1234;
  s.market.wood = 12;
  return s;
}

describe("economy in views", () => {
  it("gives a player their own economy, research and full building details", () => {
    const v = projectFor(game(), mode, "A");
    expect(v.me!.economy.population.cap).toBeGreaterThan(0);
    expect(v.me!.research).toEqual({ done: [], pending: [] });
    expect(v.me!.capitalLevel).toBe("fortified_city");
    const own = v.fields.find((f) => f.id === "1,0")!.buildings!;
    expect(own).toContainEqual(expect.objectContaining({ id: "farmA", roundsLeft: 1 }));
    expect(own).toContainEqual(expect.objectContaining({ id: "setA", off: ["housing"] }));
  });

  it("never shows another player's staffing, construction, research or resources", () => {
    const v = projectFor(game(), mode, "A");
    const foreign = v.fields.find((f) => f.id === "2,0")!;
    expect(foreign.visibility).toBe("visible");
    expect(foreign.buildings).toEqual([{ typeId: "settlement", extensions: ["market"] }]);
    const json = JSON.stringify(v);
    expect(json).not.toContain("1234");
    expect(json).not.toContain("f1_e");
    expect(json).not.toContain("farmB");
    const b = v.players.find((p) => p.id === "B")!;
    expect(b.resources).toBeNull();
    expect(b.researchDone).toBeNull();
  });

  it("shows the host every player's resources, population and research count", () => {
    const v = projectFor(game(), mode, "host");
    const b = v.players.find((p) => p.id === "B")!;
    expect(b.resources!.gold).toBe(1234);
    expect(b.researchDone).toBe(1);
    expect(b.population).toMatchObject({ total: 20 });
    expect(v.fields.find((f) => f.id === "2,0")!.buildings).toContainEqual(expect.objectContaining({ id: "farmB", roundsLeft: 1 }));
  });

  it("publishes market prices to everyone", () => {
    const v = projectFor(game(), mode, "A");
    expect(v.market.prices.wood).toBe(12);
    expect(v.market.start.wood).toBe(8);
  });

  it("does not reveal a rival's building site through the field stage", () => {
    const s = game();
    s.fields["2,0"]!.buildings = [{ id: "setB", typeId: "settlement", extensions: [] }, { id: "farmB", typeId: "farm", extensions: [], roundsLeft: 1 }];
    const foreign = projectFor(s, mode, "A").fields.find((f) => f.id === "2,0")!;
    expect(foreign.stage).toBe("claimed");
    expect(projectFor(s, mode, "B").fields.find((f) => f.id === "2,0")!.stage).toBe("claimed");
  });
});
