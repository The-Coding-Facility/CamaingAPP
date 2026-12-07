import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { MainMenu } from "../src/screens/MainMenu.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const admin = { ...user, role: "admin" as const };

beforeEach(() => useSettings.setState({ language: "en", theme: "fantasy", reduceMotion: true, backendKind: "remote", serverUrl: "https://forge.example.com" }));

describe("main menu", () => {
  it("hides Command from normal players", async () => {
    renderApp(<MainMenu />, { backend: fakeBackend(user) });
    expect(await screen.findByText("Start campaign")).toBeTruthy();
    expect(screen.queryByText("Command")).toBeNull();
  });

  it("shows Command to admins", async () => {
    renderApp(<MainMenu />, { backend: fakeBackend(admin) });
    expect(await screen.findByText("Command")).toBeTruthy();
  });

  it("switches to German with the language button", async () => {
    renderApp(<MainMenu />, { backend: fakeBackend(user) });
    await screen.findByText("Start campaign");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Switch language" })));
    expect(await screen.findByText("Kampagne starten")).toBeTruthy();
    expect(useSettings.getState().language).toBe("de");
  });

  it("switches the theme in the settings sheet", async () => {
    renderApp(<MainMenu />, { backend: fakeBackend(user) });
    await screen.findByText("Start campaign");
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Settings" })));
    await act(async () => fireEvent.click(await screen.findByRole("radio", { name: /Sci-Fi/ })));
    expect(document.documentElement.dataset.theme).toBe("scifi");
  });

  it("offers to continue the latest running campaign", async () => {
    const backend = fakeBackend(user, {
      listCampaigns: async () => ({
        hosted: [],
        joined: [{ id: "c1", name: "Siege of the Ashen Vale", modeId: "crowns-and-blades", status: "active", round: 4, playerCount: 4, joinedCount: 4, isHost: false, createdAt: "2026-12-01" }],
      }),
    });
    renderApp(<MainMenu />, { backend });
    expect(await screen.findByText("Siege of the Ashen Vale")).toBeTruthy();
  });
});
