import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { projectFor } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { TERRAIN_GLYPHS } from "../src/map/terrain-icons.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", reduceMotion: true, tutorials: "off" }));

const hexOf = (q: number, r: number) => screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${q},${r} `))!;
const icon = (hex: Element) => hex.querySelector("use")?.getAttribute("href");

describe("terrain icons", () => {
  it("has a drawn icon for every terrain of Crowns and Blades", () => {
    for (const id of Object.keys(crownsMode().terrain)) expect(TERRAIN_GLYPHS[id], id).toBeTruthy();
  });

  for (const theme of ["fantasy", "scifi"] as const) {
    it(`marks every field you can see with its terrain in the middle (${theme})`, async () => {
      useSettings.setState({ theme });
      const mode = crownsMode();
      const view = projectFor(realmState(), mode, "p1");
      renderApp(<AtlasTab view={view} mode={mode} canAct busy={false} error={null} onCommand={() => undefined} />);
      await screen.findByRole("group", { name: "Atlas" });
      const busy = new Set(view.forces.map((f) => f.fieldId));
      const free = view.fields.filter((f) => f.visibility === "visible" && !f.buildings?.length && !busy.has(f.id));
      expect(free.length).toBeGreaterThan(3);
      for (const f of free) expect(icon(hexOf(f.q, f.r))).toBe(`#wf-terrain-${f.terrain}`);
      for (const id of new Set(free.map((f) => f.terrain))) expect(document.getElementById(`wf-terrain-${id}`)).toBeTruthy();
      // The capital's crown keeps the middle; land nobody has seen shows no terrain.
      const capital = view.fields.find((f) => f.buildings?.some((b) => b.typeId === "capital") && f.ownerId === "p1")!;
      expect(icon(hexOf(capital.q, capital.r))).toBeUndefined();
      for (const f of view.fields.filter((x) => x.visibility === "unexplored")) expect(icon(hexOf(f.q, f.r))).toBeUndefined();
    });
  }
});
