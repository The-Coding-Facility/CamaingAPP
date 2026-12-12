import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { projectFor, type GameState } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { constructionRounds } from "../src/map/HexMap.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const capitalField = (s: GameState) => Object.values(s.fields).find((f) => f.ownerId === "p1" && f.buildings.some((b) => b.typeId === "capital"))!;
const hexOf = (q: number, r: number) => screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${q},${r} `))!;

function show(s: GameState, as: "p1" | "p2" = "p1") {
  const mode = crownsMode();
  renderApp(<AtlasTab view={projectFor(s, mode, as)} mode={mode} canAct busy={false} error={null} onCommand={() => undefined} />);
}

describe("construction on the Atlas (0.9.0)", () => {
  for (const theme of ["scifi", "fantasy"] as const) {
    it(`shows a hammer with the rounds left on a field being built on (${theme})`, async () => {
      useSettings.setState({ theme });
      let q = 0, r = 0;
      const s = realmState((st) => {
        const f = capitalField(st);
        ({ q, r } = f);
        f.buildings.push({ id: "farm1", typeId: "farm", extensions: [], roundsLeft: 2 });
      });
      show(s);
      await screen.findByRole("group", { name: "Atlas" });
      const mark = hexOf(q, r).querySelector('[data-testid="construction"]')!;
      expect(mark).toBeTruthy();
      expect(mark.textContent).toBe("2");
      expect(mark.querySelector('[data-glyph="hammer"], path')).toBeTruthy();
    });
  }

  it("shows the smallest number of rounds over buildings and pending extensions", async () => {
    let q = 0, r = 0;
    const s = realmState((st) => {
      const f = capitalField(st);
      ({ q, r } = f);
      f.buildings.push({ id: "farm1", typeId: "farm", extensions: [], roundsLeft: 3 });
      f.buildings.push({ id: "farm2", typeId: "farm", extensions: [], pendingExtensions: [{ id: "orchard", roundsLeft: 1 }] });
    });
    show(s);
    await screen.findByRole("group", { name: "Atlas" });
    expect(hexOf(q, r).querySelector('[data-testid="construction"]')!.textContent).toBe("1");
  });

  it("shows nothing on finished fields", async () => {
    show(realmState());
    await screen.findByRole("group", { name: "Atlas" });
    expect(document.querySelector('[data-testid="construction"]')).toBeNull();
  });

  it("keeps other realms' construction secret", async () => {
    let q = 0, r = 0;
    const s = realmState((st) => {
      st.settings = { ...st.settings, fogOfWar: false };
      const f = capitalField(st);
      ({ q, r } = f);
      f.buildings.push({ id: "farm1", typeId: "farm", extensions: [], roundsLeft: 2 });
      f.buildings[0]!.pendingExtensions = [{ id: "x", roundsLeft: 1 }];
    });
    show(s, "p2");
    await screen.findByRole("group", { name: "Atlas" });
    expect(hexOf(q, r)).toBeTruthy();
    expect(document.querySelector('[data-testid="construction"]')).toBeNull();
  });

  it("works out the rounds left of a field", () => {
    expect(constructionRounds({ buildings: [{ typeId: "farm", extensions: [], roundsLeft: 4 }, { typeId: "mine", extensions: [], pendingExtensions: [{ id: "quarry", roundsLeft: 2 }] }] } as never)).toBe(2);
    expect(constructionRounds({ buildings: [{ typeId: "farm", extensions: [] }] } as never)).toBeNull();
    expect(constructionRounds({ buildings: null } as never)).toBeNull();
  });
});
