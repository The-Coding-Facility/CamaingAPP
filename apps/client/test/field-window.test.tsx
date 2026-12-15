import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectFor, type GameState } from "@warforge/engine";
import { FieldSheet } from "../src/map/FieldSheet.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "fantasy", reduceMotion: true, tutorials: "off" }));

const mode = crownsMode();
/** Rich, with every building researched. */
const rich = (g: GameState) => {
  g.players.p1!.resources = { ...g.players.p1!.resources, gold: 50000, wood: 5000, stone: 5000, planks: 5000 };
  for (const def of Object.values(mode.buildings)) {
    if (def.requires) g.players.p1!.research.done.push(def.requires);
    for (const ext of Object.values(def.extensions)) if (ext.requires) g.players.p1!.research.done.push(ext.requires);
  }
};
/** A field of Anna's with the given terrain (next to nothing in particular). */
function ownField(s: GameState, terrain: string) {
  const f = s.fieldOrder.map((id) => s.fields[id]!).find((x) => x.ownerId === null && mode.terrain[x.terrain]!.passable)!;
  f.terrain = terrain;
  f.ownerId = "p1";
  f.controlBy.p1 = 100;
  return f;
}
function sheet(s: GameState, fieldId: string, onCommand = vi.fn()) {
  const view = projectFor(s, mode, "p1");
  renderApp(<FieldSheet field={view.fields.find((f) => f.id === fieldId)!} view={view} mode={mode} activeForce={null} canAct busy={false} error={null} onCommand={onCommand} />);
  return onCommand;
}

describe("the field's i (0.12.0)", () => {
  it("explains what the terrain does", () => {
    const s = realmState();
    const f = ownField(s, "swamp");
    sheet(s, f.id);
    fireEvent.click(screen.getByRole("button", { name: "About Swamp" }));
    const info = screen.getByRole("list", { name: "About Swamp" });
    const lines = within(info).getAllByRole("listitem").map((li) => li.textContent);
    expect(lines).toEqual(
      expect.arrayContaining(["1 building slot", "Armies can enter", "Can be claimed", "Moving in costs +1 AP unless it is yours", "Battles here: defender +1", "Farms produce double food"]),
    );
  });

  it("names build time, bonus slots and starting land", () => {
    const s = realmState();
    const plains = ownField(s, "plains");
    sheet(s, plains.id);
    fireEvent.click(screen.getByRole("button", { name: "About Plains" }));
    const lines = within(screen.getByRole("list", { name: "About Plains" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(lines).toEqual(expect.arrayContaining(["2 building slots + 1 without extensions", "Realms can start here"]));
    expect(lines.some((l) => /costs \+/.test(l ?? ""))).toBe(false);
  });
});

describe("building in the field window (0.12.0)", () => {
  it("lists what can be built right in the field window and builds it", () => {
    const s = realmState(rich);
    const f = ownField(s, "plains");
    const onCommand = sheet(s, f.id);
    const build = screen.getByRole("region", { name: "Build here" });
    const first = within(build).getAllByRole("button", { name: /^Build / })[0]!;
    const id = Object.entries(mode.buildings).find(([, d]) => `Build ${d.name.en}` === first.getAttribute("aria-label"))![0];
    fireEvent.click(first);
    expect(onCommand).toHaveBeenCalledWith({ type: "build", fieldId: f.id, buildingId: id });
  });

  it("offers the extensions of a building on the field", () => {
    const s = realmState(rich);
    const f = ownField(s, "plains");
    const [typeId, def] = Object.entries(mode.buildings).find(([id, d]) => id !== "capital" && Object.keys(d.extensions).length > 0)!;
    f.buildings.push({ id: "b-x", typeId, extensions: [] });
    const onCommand = sheet(s, f.id);
    const ext = screen.getByRole("region", { name: `Extensions: ${def.name.en}` });
    const button = within(ext).getAllByRole("button", { name: /^Extend / })[0]!;
    fireEvent.click(button);
    expect(onCommand).toHaveBeenCalledWith(expect.objectContaining({ type: "extend", fieldId: f.id, instanceId: "b-x" }));
  });

  it("upgrades the capital from its own field", () => {
    const s = realmState(rich);
    const home = s.fieldOrder.find((id) => s.fields[id]!.buildings.some((b) => b.typeId === "capital") && s.fields[id]!.ownerId === "p1")!;
    const onCommand = sheet(s, home);
    const level = s.fields[home]!.buildings.find((b) => b.typeId === "capital")!.level;
    const [nextId, next] = Object.entries(mode.buildings.capital!.levels!).find(([, l]) => l.after === level)!;
    const upgrade = screen.getByRole("region", { name: "Upgrade" });
    const button = within(upgrade).queryByRole("button", { name: `Upgrade to ${next.name.en}` });
    if (button) {
      fireEvent.click(button);
      expect(onCommand).toHaveBeenCalledWith({ type: "upgradeCapital", level: nextId });
    } else expect(within(upgrade).getByText(new RegExp(`Upgrade to ${next.name.en}`))).toBeTruthy();
  });

  it("shows no build section on someone else's field", () => {
    const s = realmState();
    const f = s.fieldOrder.map((id) => s.fields[id]!).find((x) => x.ownerId === "p2")!;
    sheet(s, f.id);
    expect(screen.queryByRole("region", { name: "Build here" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Build here" })).toBeNull();
  });
});
