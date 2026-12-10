import { act, fireEvent, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectFor } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

const calls = vi.hoisted(() => ({ n: 0 }));
vi.mock("../src/map/hexLayout.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("../src/map/hexLayout.js")>();
  return {
    ...real,
    hexToPixel: (...args: Parameters<typeof real.hexToPixel>) => {
      calls.n++;
      return real.hexToPixel(...args);
    },
  };
});

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

describe("atlas performance", () => {
  it("does not rebuild the hexes when nothing on the map changed", async () => {
    const mode = crownsMode();
    const view = projectFor(realmState(), mode, "p1");
    const onCommand = () => undefined;
    function Harness() {
      const [busy, setBusy] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setBusy((b) => !b)}>
            flip
          </button>
          <AtlasTab view={view} mode={mode} canAct busy={busy} error={null} onCommand={onCommand} />
        </>
      );
    }
    renderApp(<Harness />);
    await screen.findByRole("group", { name: "Atlas" });
    expect(calls.n).toBeGreaterThan(0);
    calls.n = 0;
    // The screen re-renders (busy flips) with the very same view: the map must not be drawn again.
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "flip" })));
    expect(calls.n).toBe(0);
  });
});
