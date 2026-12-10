import { act, fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";
import { createGame, projectFor, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { Backend } from "../src/backend/types.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { fakeBackend, renderApp } from "./render.js";

export const harnessSettings: CampaignSettings = {
  playerCount: 2, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: true, randomSpawn: false, teams: false,
  advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false, merchantThreshold: 800, campaignTheme: "player", startVariant: "castle",
  victory: "host", mapKey: "MAP-20000-00GS2-HWYAE-G4M88", labels: {},
};

let cached: ModeData | undefined;
export const crownsMode = () => (cached ??= loadBundledModes()["crowns-and-blades"]!);

/** Anna (p1, humans_1) and Brand (p2, orcs) on the standard test map. */
export function realmState(prepare?: (s: GameState) => void): GameState {
  const s = createGame({ mode: crownsMode(), settings: harnessSettings, players: [{ id: "p1", name: "Anna", factionId: "humans_1", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "orcs", color: "#5b8fd1" }] });
  prepare?.(s);
  return s;
}

/** Renders the campaign screen for `as` with a fake backend; returns the spies. */
export function renderCampaign(state: GameState, as: "p1" | "p2" | "host" = "p1", over: Partial<Backend> = {}, detailOver: Partial<CampaignDetail> = {}) {
  const mode = crownsMode();
  const view: PlayerView = projectFor(state, mode, as);
  const sendCommand = vi.fn(async () => view);
  const sendHostCommand = vi.fn(async () => projectFor(state, mode, "host"));
  const detail: CampaignDetail = {
    id: "c1", name: "Ledger of Ash", modeId: "crowns-and-blades", status: "active", round: state.round, playerCount: 2, joinedCount: 2, isHost: as === "host", createdAt: "",
    settings: state.settings, members: [{ userId: "u1", displayName: "Anna", playerId: "p1", factionId: "humans_1", color: "#e8545b" }, { userId: "u2", displayName: "Brand", playerId: "p2", factionId: "orcs", color: "#5b8fd1" }],
    myPlayerId: as === "host" ? null : as, ...detailOver,
  };
  const backend = fakeBackend({ id: "u1", email: "a@b.c", displayName: "Anna", role: "user" }, { getCampaign: async () => detail, getView: async () => view, getModeData: async () => mode, sendCommand, sendHostCommand, ...over });
  renderApp(<CampaignScreen id="c1" />, { backend });
  return { view, sendCommand, sendHostCommand };
}

/** Opens a tab, also through "More". */
export async function openCampaignTab(name: string) {
  const tab = await screen.findByRole("tab", { name });
  await act(async () => fireEvent.click(tab));
}

export const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
