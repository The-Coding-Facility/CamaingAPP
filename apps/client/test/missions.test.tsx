import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyCommand, createGame, modeSummary, type GameState } from "@warforge/engine";
import type { ModeSummary } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, harnessSettings, openCampaignTab, renderCampaign } from "./campaign-harness.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
let summary: ModeSummary;
beforeAll(() => {
  summary = modeSummary(loadBundledModes()["crowns-and-blades"]!);
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));
const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));

const missionGame = (prepare?: (s: GameState) => void) => {
  const s = createGame({
    mode: crownsMode(),
    settings: { ...harnessSettings, startMissions: { enabled: true, offered: ["land_hunger", "first_blood", "scholar_king"], choices: 3 } },
    players: [{ id: "p1", name: "Anna", factionId: "humans_1", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "orcs", color: "#5b8fd1" }],
  });
  prepare?.(s);
  return s;
};

describe("start missions in the wizard", () => {
  it("lets the host switch them on, pick the missions and how many each player chooses from", async () => {
    const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [summary], createCampaign: create }) });
    await screen.findByText("Crowns and Blades");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Siege" } });
    await click(screen.getByRole("button", { name: "Next" }));
    await click(screen.getByRole("switch", { name: /Start missions/ }));
    const list = screen.getByRole("group", { name: "Missions on offer" });
    const boxes = within(list).getAllByRole("checkbox") as HTMLInputElement[];
    expect(boxes.length).toBeGreaterThanOrEqual(8);
    expect(boxes.every((b) => b.checked)).toBe(true);
    await click(within(list).getByRole("checkbox", { name: "Survivor" }));
    fireEvent.change(screen.getByLabelText("Each player chooses from"), { target: { value: "2" } });
    for (let i = 0; i < 3; i++) await click(screen.getByRole("button", { name: "Next" }));
    await click(screen.getByRole("button", { name: "Create campaign" }));
    const sent = create.mock.calls[0]![0].settings.startMissions!;
    expect(sent.enabled).toBe(true);
    expect(sent.choices).toBe(2);
    expect(sent.offered).not.toContain("survivor");
    expect(sent.offered).toContain("land_hunger");
  });
});

describe("choosing a start mission", () => {
  it("shows the offers on the overview and sends the choice after a confirmation", async () => {
    const { sendCommand } = renderCampaign(missionGame());
    await openCampaignTab("Overview");
    const box = await screen.findByRole("region", { name: "Choose your start mission" });
    const cards = within(box).getAllByRole("article");
    expect(cards).toHaveLength(3);
    const land = within(box).getByRole("article", { name: "Land Hunger" });
    expect(within(land).getByText("Own 12 fields.")).toBeTruthy();
    await click(within(land).getByRole("button", { name: "Choose Land Hunger" }));
    const confirm = await screen.findByRole("dialog", { name: "Choose your start mission" });
    expect(within(confirm).getByText(/Only you and the host/)).toBeTruthy();
    await click(within(confirm).getByRole("button", { name: "Choose" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "chooseMission", missionId: "land_hunger" }, 1, undefined);
  });

  it("shows the chosen mission as a quest in the player's language", async () => {
    useSettings.setState({ language: "de" });
    const s = applyCommand(missionGame(), crownsMode(), "p1", { type: "chooseMission", missionId: "land_hunger" }).state;
    renderCampaign(s);
    const tabs = await screen.findByRole("tablist", { name: "Bereiche" });
    await click(within(tabs).getByRole("tab", { name: "Hof" }));
    await click(within(screen.getByRole("tablist", { name: "Hof" })).getByRole("tab", { name: "Quests" }));
    const card = await screen.findByRole("article", { name: "Landhunger" });
    expect(within(card).getByText("Startmission")).toBeTruthy();
    expect(within(card).getByText("Besitze 12 Felder.")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Wähle deine Startmission" })).toBeNull();
  });

  it("tells the host who has chosen", async () => {
    const s = applyCommand(missionGame(), crownsMode(), "p1", { type: "chooseMission", missionId: "first_blood" }).state;
    renderCampaign(s, "host");
    await openCampaignTab("Quests");
    const box = await screen.findByRole("region", { name: "Start missions" });
    expect(within(box).getByText("Anna: First Blood")).toBeTruthy();
    expect(within(box).getByText("Brand: still choosing")).toBeTruthy();
  });
});
