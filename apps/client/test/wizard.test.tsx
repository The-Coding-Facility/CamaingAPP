import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary } from "@warforge/engine";
import { CampaignSettingsSchema, type ModeSummary } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { JoinScreen } from "../src/screens/JoinScreen.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
let mode: ModeSummary;
beforeAll(() => {
  mode = modeSummary(loadBundledModes()["crowns-and-blades"]!);
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

const next = () => screen.getByRole("button", { name: "Next" }) as HTMLButtonElement;

async function renderWizard(create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }))) {
  renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [mode], createCampaign: create }) });
  await screen.findByText("Crowns and Blades");
  return create;
}

async function goToStep(n: number) {
  fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Siege of the Ashen Vale" } });
  for (let i = 1; i < n; i++) await act(async () => fireEvent.click(next()));
}

describe("create wizard", () => {
  it("needs a campaign name before going on", async () => {
    await renderWizard();
    expect(next().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Siege" } });
    expect(next().disabled).toBe(false);
  });

  it("explains when max AP is lower than AP per round", async () => {
    await renderWizard();
    await goToStep(2);
    fireEvent.change(screen.getByLabelText("AP per round"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Max AP"), { target: { value: "3" } });
    expect(screen.getByText("Max AP must be at least AP per round.")).toBeTruthy();
    expect(next().disabled).toBe(true);
  });

  it("rejects an invalid map key and locks the map settings for a valid one", async () => {
    await renderWizard();
    await goToStep(3);
    const key = screen.getByLabelText("Map key");
    fireEvent.change(key, { target: { value: "MAP-XYZ" } });
    expect(screen.getByText(/not a valid map key/i)).toBeTruthy();
    expect(next().disabled).toBe(true);
    fireEvent.change(key, { target: { value: "map-20000-00gs2-hwyae-g4m88" } });
    expect(next().disabled).toBe(false);
    await act(async () => fireEvent.click(next()));
    await act(async () => fireEvent.click(next()));
    const hexes = screen.getByLabelText("Number of fields") as HTMLInputElement;
    expect(hexes.disabled).toBe(true);
    expect(hexes.value).toBe("50");
  });

  it("creates the campaign with valid settings", async () => {
    const create = await renderWizard();
    await goToStep(5);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create campaign" })));
    expect(create).toHaveBeenCalledTimes(1);
    const input = create.mock.calls[0]![0];
    expect(input.name).toBe("Siege of the Ashen Vale");
    expect(input.modeId).toBe("crowns-and-blades");
    expect(CampaignSettingsSchema.safeParse(input.settings).success).toBe(true);
    expect(input.settings.mapKey).toMatch(/^MAP-/);
    expect(input.settings).toMatchObject({ playerCount: 4, apPerRound: 3, maxAp: 6, startingGold: 500, merchantThreshold: 800, victory: "annihilation", campaignTheme: "player", startVariant: "castle" });
  });
});

describe("victory settings in the wizard", () => {
  it("asks for the domination share and the round limit when chosen", async () => {
    const create = await renderWizard();
    await goToStep(2);
    expect(screen.queryByLabelText("Domination share (%)")).toBeNull();
    await act(async () => fireEvent.change(screen.getByLabelText("Victory"), { target: { value: "domination" } }));
    await act(async () => fireEvent.change(screen.getByLabelText("Domination share (%)"), { target: { value: "45" } }));
    await act(async () => fireEvent.change(screen.getByLabelText("Victory"), { target: { value: "roundLimit" } }));
    await act(async () => fireEvent.change(screen.getByLabelText("Last round"), { target: { value: "24" } }));
    await act(async () => fireEvent.click(screen.getByRole("switch", { name: /Inactive host/ })));
    for (let i = 2; i < 5; i++) await act(async () => fireEvent.click(next()));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create campaign" })));
    expect(create.mock.calls[0]![0].settings).toMatchObject({ victory: "roundLimit", dominationPct: 45, roundLimit: 24, inactiveHost: true });
  });
});

describe("join screen", () => {
  it("disables factions and colors that are taken", async () => {
    const backend = fakeBackend(user, {
      listModes: async () => [mode],
      previewInvite: async () => ({ id: "c1", name: "Siege of the Ashen Vale", modeId: "crowns-and-blades", status: "setup", playerCount: 4, joinedCount: 1, allowDuplicateFactions: false, takenFactions: ["orcs"], takenColors: ["#e8545b"] }),
    });
    renderApp(<JoinScreen />, { backend });
    fireEvent.change(screen.getByLabelText("Invite code"), { target: { value: "7qk2m9xa" } });
    expect((screen.getByLabelText("Invite code") as HTMLInputElement).value).toBe("7QK2-M9XA");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Find campaign" })));
    expect(await screen.findByText("Siege of the Ashen Vale")).toBeTruthy();
    const factions = screen.getByRole("radiogroup", { name: "Faction" });
    expect((within(factions).getByRole("radio", { name: /Orcs/ }) as HTMLInputElement).disabled).toBe(true);
    expect((within(factions).getByRole("radio", { name: /Humans 1/ }) as HTMLInputElement).disabled).toBe(false);
    const colors = screen.getByRole("radiogroup", { name: "Color" });
    expect((within(colors).getByRole("radio", { name: "#e8545b" }) as HTMLInputElement).disabled).toBe(true);
  });
});
