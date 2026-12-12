import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, projectFor, tradeQuote, type GameState, type PlayerView } from "@warforge/engine";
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

const openTab = (name: RegExp) => openCampaignTab(name);

describe("research tab", () => {
  it("sends research for an available node", async () => {
    const { sendCommand } = setup(game((s) => { s.players.p1!.resources.research_points = 150; }));
    await openTab(/Research/);
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Research Farm" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "research", nodeId: "f1_a" }, 1, undefined);
  });

  it("says why a later chapter is locked", async () => {
    setup(game());
    await openTab(/Research/);
    const node = await screen.findByRole("listitem", { name: "Smithy and tools" });
    expect(within(node).getByText("Needs capital: Castle")).toBeTruthy();
  });

  it("shows everyone's progress to the host", async () => {
    setup(game((s) => { s.players.p2!.research.done.push("f1_a", "f1_e"); }), "host");
    await openTab(/Research/);
    const row = await screen.findByRole("row", { name: /Brand/ });
    expect(within(row).getByText("2")).toBeTruthy();
  });
});

describe("market tab", () => {
  it("shows the same buy total as the engine", async () => {
    const s = game((st) => { st.market.wood = 11.3; });
    setup(s);
    await openTab(/Market/);
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: /^Wood/ })));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Amount" }), { target: { value: "7" } });
    const quote = tradeQuote(11.3, mode.resources.wood!.market!, 7, "buy", mode.rules.economy.market.stepPct);
    expect(screen.getByRole("button", { name: `Buy 7 for ${quote.total} gold` })).toBeTruthy();
  });

  it("offers no Buy for sale-only goods", async () => {
    const { sendCommand } = setup(game((st) => { st.players.p1!.resources.furniture = 3; }));
    await openTab(/Market/);
    const row = await screen.findByRole("button", { name: /^Furniture/ });
    expect(within(row).getByText("sale only")).toBeTruthy();
    await act(async () => fireEvent.click(row));
    expect(screen.queryByRole("button", { name: /^Buy/ })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /^Sell 1 for/ })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "trade", resourceId: "furniture", amount: 1, side: "sell" }, 1, undefined);
  });
});

describe("capital upgrade", () => {
  it("upgrades the capital once its research is done", async () => {
    const { sendCommand } = setup(game((st) => { st.players.p1!.research.done.push("f1_n"); st.players.p1!.resources.gold = 99999; st.players.p1!.resources.stone = 9999; st.players.p1!.resources.wood = 9999; st.players.p1!.resources.prestige = 200; }));
    await openTab(/Economy/);
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Upgrade to Castle" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "upgradeCapital", level: "castle" }, 1, undefined);
  });
});

describe("overview", () => {
  it("shows the resource forecast and research count", async () => {
    // 45 people eat more than the capital's 25 food (0.9.0).
    setup(game((st) => { st.players.p1!.research.done.push("f1_a"); st.players.p1!.resources.population = 45; }));
    await openTab(/Overview/);
    const food = await screen.findByRole("listitem", { name: "Food" });
    expect(food.querySelector("[data-sign]")!.getAttribute("data-sign")).toBe("negative");
    expect(screen.getByText("1 researched")).toBeTruthy();
  });
});
