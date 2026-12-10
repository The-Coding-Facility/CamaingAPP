import "fake-indexeddb/auto";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { modeSummary, projectFor } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { createLocalBackend } from "../src/backend/local.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { seatOf } from "../src/campaign/seat.js";
import { buildInput, initialState, validateStep } from "../src/screens/CreateWizard/state.js";
import { useSettings } from "../src/state/settings.js";
import { harnessSettings, realmState } from "./campaign-harness.js";
import { renderApp } from "./render.js";

let modes: Record<string, ModeData>;
beforeAll(() => {
  modes = loadBundledModes();
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));

describe("seat", () => {
  it("is the first player who is not ready, else the host", () => {
    const s = realmState();
    const mode = modes["crowns-and-blades"]!;
    expect(seatOf(projectFor(s, mode, "host"))).toBe("p1");
    s.players.p1!.ready = true;
    expect(seatOf(projectFor(s, mode, "host"))).toBe("p2");
    s.players.p2!.ready = true;
    expect(seatOf(projectFor(s, mode, "host"))).toBe("host");
    s.players.p2!.ready = false;
    s.players.p2!.eliminated = true;
    expect(seatOf(projectFor(s, mode, "host"))).toBe("host");
  });
});

describe("pass and play screen", () => {
  it("hands the device from player to player and back to the host", async () => {
    const b = createLocalBackend({ modes });
    const c = await b.createCampaign({
      name: "Kitchen Table",
      modeId: "crowns-and-blades",
      settings: harnessSettings,
      localPlayers: [
        { name: "Anna", factionId: "humans_1", color: "#e8545b" },
        { name: "Brand", factionId: "orcs", color: "#5b8fd1", pin: "4321" },
      ],
      passAndPlay: true,
    });
    renderApp(<CampaignScreen id={c.id} />, { backend: b });

    // Anna's turn is hidden until she takes the device.
    let hand = await screen.findByRole("dialog", { name: "Pass the device to Anna" });
    expect(screen.queryByRole("button", { name: "Ready" })).toBeNull();
    expect(screen.queryByLabelText("View as")).toBeNull();
    await click(within(hand).getByRole("button", { name: "I am Anna" }));
    expect(await screen.findByText("Anna's turn")).toBeTruthy();
    await click(await screen.findByRole("button", { name: "Ready" }));

    // Brand is next and has a PIN.
    hand = await screen.findByRole("dialog", { name: "Pass the device to Brand" });
    expect(screen.queryByText("Anna's turn")).toBeNull();
    fireEvent.change(within(hand).getByLabelText("PIN"), { target: { value: "0000" } });
    await click(within(hand).getByRole("button", { name: "I am Brand" }));
    expect(await within(hand).findByText("Wrong PIN. Try again.")).toBeTruthy();
    fireEvent.change(within(hand).getByLabelText("PIN"), { target: { value: "4321" } });
    await click(within(hand).getByRole("button", { name: "I am Brand" }));
    expect(await screen.findByText("Brand's turn")).toBeTruthy();
    await click(await screen.findByRole("button", { name: "Ready" }));

    // Everyone is ready: the host ends the round.
    hand = await screen.findByRole("dialog", { name: "Pass the device to the host" });
    await click(within(hand).getByRole("button", { name: "I am the host" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Next round" })).toBeTruthy());
  });
});

describe("wizard", () => {
  it("sends the play style and the PINs", () => {
    const mode = modeSummary(modes["crowns-and-blades"]!);
    const s = { ...initialState(mode), name: "Kitchen Table", passAndPlay: true };
    s.players = [
      { name: "Anna", factionId: "humans_1", color: "#e8545b", pin: "" },
      { name: "Brand", factionId: "orcs", color: "#5b8fd1", pin: "12" },
    ];
    expect(validateStep("players", s, mode, true).pins).toBeTruthy();
    s.players[1]!.pin = "4321";
    expect(validateStep("players", s, mode, true).pins).toBeUndefined();
    const input = buildInput(s, true, 7);
    expect(input.passAndPlay).toBe(true);
    expect(input.localPlayers).toEqual([
      { name: "Anna", factionId: "humans_1", color: "#e8545b" },
      { name: "Brand", factionId: "orcs", color: "#5b8fd1", pin: "4321" },
    ]);
    // Test mode (switching freely) never sends PINs.
    expect(buildInput({ ...s, passAndPlay: false }, true, 7).localPlayers?.[1]).not.toHaveProperty("pin");
  });
});
