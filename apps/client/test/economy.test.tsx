import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, projectFor, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";
import { openCampaignTab } from "./campaign-harness.js";

const settings: CampaignSettings = {
  playerCount: 2, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: true, randomSpawn: false, teams: false,
  advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false, merchantThreshold: 800, campaignTheme: "player", startVariant: "castle",
  victory: "host", mapKey: "MAP-20000-00GS2-HWYAE-G4M88", labels: {},
};

let mode: ModeData;
beforeAll(() => {
  mode = loadBundledModes()["crowns-and-blades"]!;
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

function game(prepare?: (s: GameState) => void): GameState {
  const s = createGame({ mode, settings, players: [{ id: "p1", name: "Anna", factionId: "humans_1", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "orcs", color: "#5b8fd1" }] });
  prepare?.(s);
  return s;
}

function setup(state: GameState, as: "p1" | "host" = "p1") {
  const view: PlayerView = projectFor(state, mode, as);
  const sendCommand = vi.fn(async () => view);
  const detail: CampaignDetail = { id: "c1", name: "Ledger of Ash", modeId: "crowns-and-blades", status: "active", round: 1, playerCount: 2, joinedCount: 2, isHost: as === "host", createdAt: "", settings, members: [], myPlayerId: as === "host" ? null : "p1" };
  const backend = fakeBackend({ id: "u1", email: "a@b.c", displayName: "Anna", role: "user" }, { getCampaign: async () => detail, getView: async () => view, getModeData: async () => mode, sendCommand });
  renderApp(<CampaignScreen id="c1" />, { backend });
  return { view, sendCommand };
}

async function openEconomy() {
  await openCampaignTab("Economy");
}

describe("economy tab", () => {
  it("shows a negative net per round in red", async () => {
    // 45 people eat 45 food; the capital gives 25 (0.9.0).
    setup(game((st) => (st.players.p1!.resources.population = 45)));
    await openEconomy();
    const food = await screen.findByRole("button", { name: /^Food/ });
    const net = food.querySelector("[data-sign]")!;
    expect(net.getAttribute("data-sign")).toBe("negative");
    expect(net.textContent).toBe("−20");
  });

  it("explains why a locked farm cannot be built", async () => {
    setup(game());
    await openEconomy();
    await act(async () => fireEvent.click((await screen.findAllByRole("button", { name: "Build" }))[0]!));
    const farm = await screen.findByRole("listitem", { name: "Farm" });
    expect(within(farm).getByText(/^Research required/)).toBeTruthy();
    expect(within(farm).queryByRole("button", { name: "Build Farm" })).toBeNull();
  });

  it("sends the build command for an available building", async () => {
    const s = game((st) => {
      st.players.p1!.research.done.push("f1_a");
      st.players.p1!.resources.wood = 1000;
    });
    const home = Object.values(s.fields).find((f) => f.ownerId === "p1")!;
    const { sendCommand } = setup(s);
    await openEconomy();
    await act(async () => fireEvent.click((await screen.findAllByRole("button", { name: "Build" }))[0]!));
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Build Farm" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "build", fieldId: home.id, buildingId: "farm" }, 1, undefined);
  });

  it("lists every realm for the host", async () => {
    setup(game(), "host");
    await openEconomy();
    const table = await screen.findByRole("table", { name: "Realms" });
    expect(within(table).getByText("Anna")).toBeTruthy();
    expect(within(table).getByText("Brand")).toBeTruthy();
  });

  it("keeps Players and Settings behind the campaign button", async () => {
    setup(game(), "host");
    await openCampaignTab("Settings");
    const row = screen.getByRole("tablist", { name: "Campaign" });
    expect(within(row).getAllByRole("tab").map((x) => x.textContent)).toEqual(["Players", "Settings"]);
    expect(within(row).getByRole("tab", { name: /Settings/ }).getAttribute("aria-selected")).toBe("true");
  });
});
