import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectFor, type GameState } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { useSettings } from "../src/state/settings.js";
import { openCampaignTab, renderCampaign } from "./campaign-harness.js";
import { renderApp } from "./render.js";
import { capitalField, galaxyState, starfallMode, troopers } from "./starfall-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

describe("food ships on screen (0.10.0)", () => {
  it("builds food ships at a spaceport", async () => {
    const s = galaxyState((st) => capitalField(st, "p1").buildings.push({ id: "port", typeId: "spaceport", extensions: [] }));
    const home = capitalField(s, "p1").id;
    const onCommand = vi.fn();
    const mode = starfallMode();
    renderApp(<AtlasTab view={projectFor(s, mode, "p1")} mode={mode} canAct busy={false} error={null} onCommand={onCommand} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${home} `) })));
    const ships = screen.getByRole("region", { name: "Food ships" });
    expect(within(ships).getByText("Each ship carries 50 food.")).toBeTruthy();
    fireEvent.change(within(ships).getByLabelText("Ships"), { target: { value: "3" } });
    expect(within(ships).getByText(/75 Industry · 15 Fuel/)).toBeTruthy();
    await act(async () => fireEvent.click(within(ships).getByRole("button", { name: "Build ships" })));
    expect(onCommand).toHaveBeenCalledWith({ type: "buildShips", fieldId: home, count: 3 });
  });

  it("offers no shipyard where there is no spaceport", async () => {
    const s = galaxyState();
    const mode = starfallMode();
    renderApp(<AtlasTab view={projectFor(s, mode, "p1")} mode={mode} canAct busy={false} error={null} onCommand={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${capitalField(s, "p1").id} `) })));
    expect(screen.queryByRole("region", { name: "Food ships" })).toBeNull();
  });

  it("shows ships, cargo and supply on the armies page and moves ships to a new group", async () => {
    let fid = "";
    const s = galaxyState((st) => {
      const enemy = capitalField(st, "p2").id;
      fid = "fa";
      st.forces.fa = { id: "fa", ownerId: "p1", fieldId: enemy, name: "First fleet", kind: "army", soldiers: [troopers()], ships: 2, cargo: 80, plannedPath: [], movesThisRound: 0, supply: {} } as unknown as GameState["forces"][string];
    });
    const { sendCommand } = renderCampaign(s, "p1", {}, { modeId: "starfall" }, starfallMode());
    await openCampaignTab("Armies");
    const card = await screen.findByRole("region", { name: "First fleet" });
    expect(within(card).getByText("2 food ships · 80 food on board")).toBeTruthy();
    expect(within(card).getByText(/Out of supply — eats \d+ food per round from its ships/)).toBeTruthy();
    fireEvent.change(within(card).getByLabelText("Ships to move"), { target: { value: "1" } });
    await act(async () => fireEvent.click(within(card).getByRole("button", { name: "Move ships" })));
    await waitFor(() => expect(sendCommand).toHaveBeenCalledWith("c1", { type: "transferShips", fromForceId: fid, count: 1 }, 1, undefined));
  });
});
