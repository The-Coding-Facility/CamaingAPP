import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import { createGame, projectFor, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { Backend } from "../src/backend/types.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { TAB_GROUPS, type TabId } from "../src/campaign/TabBar.js";
import enGame from "../src/i18n/en-game.json" with { type: "json" };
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
export function renderCampaign(state: GameState, as: "p1" | "p2" | "host" = "p1", over: Partial<Backend> = {}, detailOver: Partial<CampaignDetail> = {}, modeOver?: ModeData) {
  const mode = modeOver ?? crownsMode();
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

/** Opens a page of the campaign menu by its label: first its group, then (if the group has several) the page. */
export async function openCampaignTab(name: string | RegExp) {
  const matches = (label: string) => (typeof name === "string" ? label === name : name.test(label));
  const id = (Object.keys(enGame.campaign) as string[]).find((k) => TAB_GROUPS.some((g) => g.tabs.includes((k === "events_tab" ? "events" : k) as TabId)) && matches((enGame.campaign as Record<string, string>)[k]!));
  if (!id) throw new Error(`No campaign page called ${String(name)}`);
  const tab = (id === "events_tab" ? "events" : id) as TabId;
  const group = TAB_GROUPS.find((g) => g.tabs.includes(tab))!;
  const sections = await screen.findByRole("tablist", { name: "Sections" });
  // Fantasy names the map group "Atlas" (0.8.0).
  const texts = enGame.campaign as Record<string, string>;
  const label = [texts[`group_${group.id}`]!, ...(group.id === "map" ? [texts.group_map_fantasy!] : [])].find((l) => within(sections).queryByRole("tab", { name: l }))!;
  await act(async () => fireEvent.click(within(sections).getByRole("tab", { name: label })));
  // A group with one page has no row (and in Fantasy the Atlas page's own view switch is also called "Atlas").
  const row = group.tabs.length > 1 ? screen.queryByRole("tablist", { name: label }) : null;
  if (row) await act(async () => fireEvent.click(within(row).getByRole("tab", { name })));
  // Let the page transition finish, so only the new page is on screen.
  await waitFor(() => expect(document.querySelectorAll("[data-page]").length).toBe(1));
}

export const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
