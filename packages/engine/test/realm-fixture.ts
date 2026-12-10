import { migrateState } from "../src/migrate.js";
import type { GameState } from "../src/types.js";
import { crowns, fixtureGame } from "./helpers.js";

/**
 * A realm fixture: A owns 0,0 (capital) and 1,0 (settlement with a tavern and a lumber camp);
 * B owns 3,0 (capital). A's force a1 stands at 0,0, B's force b1 at 3,0. Round 4 (summer).
 */
export function realmGame(build: (s: GameState) => void = () => undefined): GameState {
  const s = migrateState(fixtureGame({ round: 4 }), crowns());
  const own = (id: string, pid: string, buildings: GameState["fields"][string]["buildings"]) => {
    const f = s.fields[id]!;
    f.ownerId = pid;
    f.controlBy[pid] = 100;
    f.buildings = buildings;
  };
  own("0,0", "A", [{ id: "capA", typeId: "capital", level: "fortified_city", extensions: [] }]);
  own("1,0", "A", [
    { id: "set1", typeId: "settlement", extensions: [] },
    { id: "tav1", typeId: "tavern", extensions: [] },
    { id: "lum1", typeId: "lumber_camp", extensions: [] },
  ]);
  own("3,0", "B", [{ id: "capB", typeId: "capital", level: "fortified_city", extensions: [] }]);
  for (const p of Object.values(s.players)) Object.assign(p.resources, { gold: 1000, prestige: 50, population: 30, herbs: 50, wood: 100, stone: 100, faction_resource: 30 });
  build(s);
  return s;
}
