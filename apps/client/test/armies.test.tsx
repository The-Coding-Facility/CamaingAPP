import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, projectFor, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { useSettings } from "../src/state/settings.js";
import { armed, fakeBackend, renderApp } from "./render.js";
import { openCampaignTab } from "./campaign-harness.js";

const settings: CampaignSettings = {
  playerCount: 2, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: true, randomSpawn: false, teams: false,
  advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false, merchantThreshold: 800, campaignTheme: "player", startVariant: "castle",
  victory: "host", mapKey: "MAP-20000-00GS2-HWYAE-G4M88", labels: {},
};

let mode: ModeData;
beforeAll(() => {
  mode = armed(loadBundledModes()["crowns-and-blades"]!);
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

function game(prepare?: (s: GameState) => void): GameState {
  const s = createGame({ mode, settings, players: [{ id: "p1", name: "Anna", factionId: "orcs", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "dwarfs", color: "#5b8fd1" }] });
  prepare?.(s);
  return s;
}

function setup(state: GameState, as: "p1" | "host" = "p1") {
  const view: PlayerView = projectFor(state, mode, as);
  const sendCommand = vi.fn(async () => view);
  const sendHostCommand = vi.fn(async () => view);
  const detail: CampaignDetail = { id: "c1", name: "Ledger of Ash", modeId: "crowns-and-blades", status: "active", round: 1, playerCount: 2, joinedCount: 2, isHost: as === "host", createdAt: "", settings, members: [], myPlayerId: as === "host" ? null : "p1" };
  const backend = fakeBackend({ id: "u1", email: "a@b.c", displayName: "Anna", role: "user" }, { getCampaign: async () => detail, getView: async () => view, getModeData: async () => mode, sendCommand, sendHostCommand });
  renderApp(<CampaignScreen id="c1" />, { backend });
  return { view, sendCommand, sendHostCommand };
}
const openArmies = () => openCampaignTab("Armies");

describe("armies tab", () => {
  it("puts Armies in its own group of the campaign menu", async () => {
    setup(game());
    const sections = await screen.findByRole("tablist", { name: "Sections" });
    expect(within(sections).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Situation", "Map", "Army", "Realm", "Court", ""]);
    await openArmies();
    expect(within(sections).getByRole("tab", { name: "Army" }).getAttribute("aria-selected")).toBe("true");
  });

  it("recruits with name, type, models, price and equipment", async () => {
    const s = game();
    const { sendCommand, view } = setup(s);
    await openArmies();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recruit" })));
    const sheet = await screen.findByRole("dialog", { name: "Recruit" });
    fireEvent.change(within(sheet).getByLabelText("Name"), { target: { value: "Pikes" } });
    fireEvent.change(within(sheet).getByLabelText("Models"), { target: { value: "12" } });
    fireEvent.change(within(sheet).getByLabelText("Gold price (points)"), { target: { value: "350" } });
    expect(within(sheet).getByText(/Ready in 4 rounds/)).toBeTruthy();
    expect(within(sheet).queryByLabelText("Equipment name")).toBeNull();
    expect(within(sheet).queryByLabelText("Skill name")).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Add skill" })).toBeTruthy();
    await act(async () => fireEvent.click(within(sheet).getByRole("button", { name: "Add equipment" })));
    fireEvent.change(within(sheet).getByLabelText("Equipment name"), { target: { value: "Long pikes" } });
    fireEvent.change(within(sheet).getByLabelText("Equipment description"), { target: { value: "Reach" } });
    await act(async () => fireEvent.click(within(sheet).getByRole("button", { name: "Add" })));
    expect(within(sheet).queryByLabelText("Equipment name")).toBeNull();
    fireEvent.change(within(sheet).getByLabelText("Gold price (points)"), { target: { value: "150" } });
    await act(async () => fireEvent.click(within(sheet).getByRole("button", { name: "Recruit for 150 gold" })));
    const site = view.me!.recruitSites[0]!;
    expect(sendCommand).toHaveBeenCalledWith(
      "c1",
      { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: { kind: "unit", name: "Pikes", typeId: "infantry", models: 12, points: 150, equipment: [{ name: "Long pikes", description: "Reach" }], skills: [] } },
      1,
      undefined,
    );
  });

  it("splits picked soldiers off into a new force", async () => {
    const s = game();
    const own = Object.values(s.forces).find((f) => f.ownerId === "p1")!;
    const { sendCommand } = setup(s);
    await openArmies();
    await act(async () => fireEvent.click(await screen.findByRole("checkbox", { name: "Select Archers" })));
    fireEvent.change(screen.getByLabelText("Name of the new force"), { target: { value: "Pickets" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Split off" })));
    const archers = own.soldiers.find((x) => x.name === "Archers")!;
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "split", forceId: own.id, soldierIds: [archers.id], name: "Pickets" }, 1, undefined);
  });

  it("lets the host see every realm's armies and edit a soldier", async () => {
    const s = game();
    const brand = Object.values(s.forces).find((f) => f.ownerId === "p2")!;
    const { sendHostCommand } = setup(s, "host");
    await openArmies();
    expect(await screen.findByRole("heading", { name: /Brand/ })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getAllByRole("button", { name: "Edit Spearmen" })[1]!));
    const sheet = await screen.findByRole("dialog", { name: "Edit Spearmen" });
    fireEvent.change(within(sheet).getByLabelText("Notes"), { target: { value: "Veterans" } });
    await act(async () => fireEvent.click(within(sheet).getByRole("button", { name: "Save" })));
    const sp = brand.soldiers.find((x) => x.name === "Spearmen")!;
    expect(sendHostCommand).toHaveBeenCalledWith("c1", { type: "editSoldier", forceId: brand.id, soldierId: sp.id, patch: expect.objectContaining({ notes: "Veterans" }) }, 1);
  });
});
