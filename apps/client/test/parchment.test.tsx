import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { projectFor } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { aged } from "../src/map/colors.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", reduceMotion: true, tutorials: "off" }));

const atlas = () => {
  const mode = crownsMode();
  const view = projectFor(realmState(), mode, "p1");
  renderApp(<AtlasTab view={view} mode={mode} canAct busy={false} error={null} onCommand={() => undefined} />);
  return { mode, view };
};

describe("parchment map", () => {
  it("draws the Fantasy atlas on old parchment with ink lines and a compass rose", async () => {
    useSettings.setState({ theme: "fantasy" });
    const { mode, view } = atlas();
    await screen.findByRole("group", { name: "Atlas" });
    expect(screen.getByTestId("parchment")).toBeTruthy();
    expect(screen.getByTestId("compass")).toBeTruthy();
    expect(screen.getByTestId("ink-lines")).toBeTruthy();
    // Terrain colours are aged towards sepia.
    const own = view.fields.find((f) => f.visibility === "visible" && !f.ownerId)!;
    const hex = screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${own.q},${own.r}`))!;
    expect(hex.querySelector("polygon")!.getAttribute("fill")).toBe(aged(mode.terrain[own.terrain]!.color));
  });

  it("keeps the Sci-Fi atlas clean", async () => {
    useSettings.setState({ theme: "scifi" });
    atlas();
    await screen.findByRole("group", { name: "Atlas" });
    expect(screen.queryByTestId("parchment")).toBeNull();
    expect(screen.queryByTestId("compass")).toBeNull();
  });

  it("ages colours towards brown parchment", () => {
    expect(aged("#00ff00")).not.toBe("#00ff00");
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(aged("#3060c0").slice(i, i + 2), 16));
    // Blue loses its punch: red and green rise towards the paper, blue drops.
    expect(r).toBeGreaterThan(0x30);
    expect(b!).toBeLessThan(0xc0);
    expect(g).toBeGreaterThan(0x60);
  });
});
