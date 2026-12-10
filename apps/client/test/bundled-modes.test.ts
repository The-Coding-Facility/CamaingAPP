import { afterEach, describe, expect, it } from "vitest";
import { loadBundledModes } from "../src/backend/bundled-modes.js";

const files = import.meta.glob("../../../modes/crowns-and-blades/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const shipped = () => Object.fromEntries(Object.entries(files).map(([p, t]) => [p.split("/").pop()!, t]));

afterEach(() => {
  delete window.warforgeDesktop;
});

describe("modes of the Windows app", () => {
  it("uses the player's edited copy when it loads", () => {
    const copy = shipped();
    copy["mode.yaml"] = copy["mode.yaml"]!.replace(/en: Crowns and Blades/, "en: Crowns and Blades (house rules)");
    window.warforgeDesktop = { getModeFiles: () => ({ "crowns-and-blades": copy }), openModesFolder: async () => "" };
    expect(loadBundledModes()["crowns-and-blades"]!.meta.name.en).toBe("Crowns and Blades (house rules)");
  });

  it("falls back to the shipped mode when an old copy no longer loads after an update", () => {
    const old = shipped();
    delete old["missions.yaml"];
    window.warforgeDesktop = { getModeFiles: () => ({ "crowns-and-blades": old }), openModesFolder: async () => "" };
    const modes = loadBundledModes();
    expect(modes["crowns-and-blades"]).toBeTruthy();
    expect(Object.keys(modes["crowns-and-blades"]!.missions).length).toBeGreaterThan(0);
  });
});
