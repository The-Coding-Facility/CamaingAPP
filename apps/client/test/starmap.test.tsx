import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, encodeMapKey, projectFor, weightKeys, type GameState } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { fieldLabel } from "../src/map/field-label.js";
import { useSettings } from "../src/state/settings.js";
import { harnessSettings } from "./campaign-harness.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

let cached: ModeData | undefined;
const starfall = () => (cached ??= loadBundledModes().starfall!);
const starfallMode = starfall;
const PLAYERS = [
  { id: "p1", name: "Anna", factionId: "imperium_1", color: "#e8545b" },
  { id: "p2", name: "Brand", factionId: "xenos_1", color: "#5b8fd1" },
];
function galaxy(prepare?: (s: GameState) => void, over: Partial<typeof harnessSettings> = {}): GameState {
  const mode = starfall();
  const s = createGame({ mode, settings: { ...harnessSettings, mapKey: encodeMapKey({ seed: 31, ...mode.mapgen.defaults, hexCount: 24 }, weightKeys(mode)), ...over }, players: PLAYERS });
  prepare?.(s);
  return s;
}
const capitalOf = (s: GameState, pid: string) => Object.values(s.fields).find((f) => f.ownerId === pid && f.buildings.some((b) => b.typeId === "capital"))!;
function show(s: GameState, as: "p1" | "host" = "p1", onCommand = vi.fn()) {
  const mode = starfall();
  const view = projectFor(s, mode, as);
  renderApp(<AtlasTab view={view} mode={mode} canAct busy={false} error={null} onCommand={onCommand} />);
  return { view, onCommand };
}
const planets = () => within(screen.getByRole("group", { name: "Atlas" })).getAllByRole("button");

describe("the star map (0.10.0)", () => {
  it("draws one line per route and one planet per field, without hexes", async () => {
    const { view } = show(galaxy(), "host");
    await screen.findByRole("group", { name: "Atlas" });
    expect(document.querySelectorAll('[data-testid="route"]')).toHaveLength(view.routes.length);
    expect(view.routes.length).toBeGreaterThanOrEqual(view.fields.length - 1);
    expect(planets()).toHaveLength(view.fields.length);
    for (const p of planets()) {
      expect(p.querySelector("polygon"), p.getAttribute("aria-label")!).toBeNull();
      expect(p.querySelector('[data-testid="planet"]')).toBeTruthy();
    }
  });

  it("names planets by their names, not by coordinates", async () => {
    const s = galaxy();
    const home = capitalOf(s, "p1");
    show(s);
    await screen.findByRole("group", { name: "Atlas" });
    const type = starfall().terrain[home.terrain]!.name.en;
    expect(screen.getByRole("button", { name: `Planet ${home.id} · ${type} · Yours` })).toBeTruthy();
    expect(planets().some((p) => /Field -?\d+,-?\d+/.test(p.getAttribute("aria-label")!))).toBe(false);
  });

  it("opens the planet's sheet titled with its name", async () => {
    const s = galaxy();
    const home = capitalOf(s, "p1");
    show(s);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${home.id} `) })));
    expect(screen.getByRole("region", { name: `Planet ${home.id}` })).toBeTruthy();
  });

  it("offers moves only to planets joined to the army's planet by a route", async () => {
    let armyField = "";
    const s = galaxy((st) => {
      const home = capitalOf(st, "p1");
      armyField = home.id;
      st.forces.f1 = { id: "f1", ownerId: "p1", fieldId: home.id, name: "First fleet", soldiers: [{ id: "s1", kind: "unit", name: "Troopers", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [] }], plannedPath: [], movesThisRound: 0 } as unknown as GameState["forces"][string];
      st.players.p1!.explored = [...st.fieldOrder];
    });
    const mode = starfall();
    const partners = new Set(s.routes!.flatMap(([a, b]) => (a === armyField ? [b] : b === armyField ? [a] : [])));
    const stranger = s.fieldOrder.find((id) => id !== armyField && !partners.has(id) && mode.terrain[s.fields[id]!.terrain]!.passable)!;
    const partner = [...partners].find((id) => mode.terrain[s.fields[id]!.terrain]!.passable)!;
    show(s);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${partner} `) })));
    expect(screen.queryByRole("button", { name: /Move here|Attack/ })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${stranger} `) })));
    expect(screen.queryByRole("button", { name: /Move here|Attack/ })).toBeNull();
  });

  it("draws the colony ship and food ships with their signs", async () => {
    const s = galaxy(undefined, { startVariant: "wagon" });
    const ship = Object.values(s.forces).find((f) => f.ownerId === "p1" && f.kind === "wagon")!;
    s.forces.c1 = { id: "c1", ownerId: "p1", fieldId: ship.fieldId, name: "Food ships", kind: "convoy", soldiers: [], ships: 2, cargo: 100, plannedPath: [], movesThisRound: 0 } as unknown as GameState["forces"][string];
    show(s);
    await screen.findByRole("group", { name: "Atlas" });
    expect(document.querySelector('[data-testid="force-wagon"] [data-glyph="rocket"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="force-convoy"] [data-glyph="chest"]')).toBeTruthy();
  });
});

describe("the star map in 0.10.1", () => {
  it("draws planets as small shaded spheres, gas giants with bands and a ring", async () => {
    const { view } = show(
      galaxy((s) => {
        // Make sure there is one of each look to check.
        const free = s.fieldOrder.filter((id) => !s.fields[id]!.ownerId);
        s.fields[free[0]!]!.terrain = "gas_giant";
        s.fields[free[1]!]!.terrain = "desert_world";
      }),
      "host",
    );
    await screen.findByRole("group", { name: "Atlas" });
    for (const p of planets()) expect(p.querySelector('[data-testid="planet"] circle[fill="url(#wf-planet-shade)"]'), p.getAttribute("aria-label")!).toBeTruthy();
    const giants = view.fields.filter((f) => f.terrain === "gas_giant");
    expect(giants.length).toBeGreaterThan(0);
    for (const g of giants) {
      const button = screen.getByRole("button", { name: new RegExp(`^Planet ${g.id} `) });
      expect(button.querySelector('[data-testid="planet-ring"]')).toBeTruthy();
      expect(button.querySelector('[data-testid="planet-bands"]')).toBeTruthy();
    }
    const rocky = view.fields.find((f) => f.terrain === "desert_world")!;
    expect(screen.getByRole("button", { name: new RegExp(`^Planet ${rocky.id} `) }).querySelector('[data-testid="planet-ring"]')).toBeNull();
  });

  it("keeps an owned planet's own colour and shows the owner as a ring", async () => {
    const s = galaxy();
    const home = capitalOf(s, "p1");
    show(s);
    await screen.findByRole("group", { name: "Atlas" });
    const button = screen.getByRole("button", { name: new RegExp(`^Planet ${home.id} `) });
    const terrainColor = starfallMode().terrain[home.terrain]!.color;
    expect(button.querySelector('[data-testid="planet"] > circle[r]:not([fill="none"])')!.getAttribute("fill")).toBe(terrainColor);
    expect(button.querySelector('[data-testid="owner-ring"]')!.getAttribute("stroke")).toBe("#e8545b");
  });

  it("draws every route alike: no fast lanes", async () => {
    show(
      galaxy((s) => {
        for (const id of s.fieldOrder) s.fields[id]!.buildings.push({ id: `port-${id}`, typeId: "spaceport", extensions: [] });
      }),
      "host",
    );
    await screen.findByRole("group", { name: "Atlas" });
    const routes = [...document.querySelectorAll('[data-testid="route"]')];
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.every((r) => !r.getAttribute("stroke-dasharray"))).toBe(true);
    expect(new Set(routes.map((r) => r.getAttribute("stroke"))).size).toBe(1);
  });

  it("says nothing about roads on a planet", async () => {
    const s = galaxy();
    const home = capitalOf(s, "p1");
    show(s);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${home.id} `) })));
    const sheet = screen.getByRole("region", { name: `Planet ${home.id}` });
    expect(within(sheet).queryByText(/road/i)).toBeNull();
  });
});

describe("roads stay in Crowns and Blades (0.10.1)", () => {
  it("still says whether a field has a road", async () => {
    const crowns = loadBundledModes()["crowns-and-blades"]!;
    const s = createGame({ mode: crowns, settings: harnessSettings, players: [{ id: "p1", name: "Anna", factionId: "humans_1", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "orcs", color: "#5b8fd1" }] });
    const home = Object.values(s.fields).find((f) => f.ownerId === "p1" && f.buildings.some((b) => b.typeId === "capital"))!;
    renderApp(<AtlasTab view={projectFor(s, crowns, "p1")} mode={crowns} canAct busy={false} error={null} onCommand={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Field ${home.q},${home.r} `) })));
    expect(within(screen.getByRole("region", { name: `Field ${home.q},${home.r}` })).getByText(/^(No road|Road) · Capital$/)).toBeTruthy();
  });
});

describe("fieldLabel", () => {
  const t = ((key: string, o: Record<string, unknown>) => (key === "campaign.field" ? `Field ${o.q},${o.r}` : key === "campaign.fieldAt" ? `${o.word} ${o.q},${o.r}` : `${o.word} ${o.name}`)) as never;
  const loc = (x: { en: string } | undefined | null) => x?.en ?? "";
  it("keeps coordinates on hex maps and uses the planet name on routes maps", () => {
    const crowns = loadBundledModes()["crowns-and-blades"]!;
    expect(fieldLabel(t, loc, crowns, { id: "K-251", q: 2, r: -1 })).toBe("Field 2,-1");
    expect(fieldLabel(t, loc, starfall(), { id: "K-251", q: 2, r: -1 })).toBe("Planet K-251");
    expect(fieldLabel(t, loc, starfall(), { id: "K-251", q: 2, r: -1 }, { field: "World" })).toBe("World K-251");
  });
});
