import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decodeMapKey, modeSummary, weightKeys } from "@warforge/engine";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const next = () => act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));

describe("Burning Worlds with the Burned map (0.12.0; 0.2.0 since 0.13.0)", () => {
  it("ships with its older version 0.1.0 still selectable", () => {
    const modes = loadBundledModes();
    expect(modes["burning-worlds"]!.meta.version).toBe("0.2.0");
    expect(modes["burning-worlds@0.1.1"]).toBeUndefined();
    expect(modes["burning-worlds@0.1.0"]!.meta.version).toBe("0.1.0");
    expect(modes["burning-worlds@0.1.0"]!.mapgen.variants).toBeUndefined();
  });

  it("asks Standard or Burned first and makes a Burned map with the chosen desert share", async () => {
    const bw = loadBundledModes()["burning-worlds"]!;
    const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(bw)], createCampaign: create }) });
    await screen.findByText("Burning Worlds");
    const map = screen.getByRole("radiogroup", { name: "Map" });
    expect(within(map).getAllByRole("radio").map((r) => r.closest("label")!.textContent)).toEqual([expect.stringContaining("Standard"), expect.stringContaining("Burned")]);
    await act(async () => fireEvent.click(within(map).getByRole("radio", { name: /Burned/ })));
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Dust" } });
    for (let i = 1; i < 5; i++) await next();
    const share = screen.getByLabelText("Desert share (%)") as HTMLInputElement;
    expect(share.value).toBe("70");
    expect(screen.queryByText("Terrain mix")).toBeNull();
    expect(screen.getByText(/100 % = only Desert/)).toBeTruthy();
    fireEvent.change(share, { target: { value: "100" } });
    for (let i = 0; i < 5 && !screen.queryByRole("button", { name: "Create campaign" }); i++) await next();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create campaign" })));
    const key = decodeMapKey(create.mock.calls[0]![0].settings.mapKey, weightKeys(bw));
    expect(key.variant).toBe(1);
    expect(key.openPct).toBe(100);
  });

  it("asks nothing about map variants for a mode without them", async () => {
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(loadBundledModes()["crowns-and-blades"]!)] }) });
    await screen.findByText("Crowns and Blades");
    expect(screen.queryByRole("radiogroup", { name: "Map" })).toBeNull();
  });
});
