import { act, fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminApi, User } from "../src/backend/types.js";
import { Command } from "../src/screens/Command/index.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const admin: User = { id: "a1", email: "admin@example.com", displayName: "Admiral", role: "admin" };
const user: User = { ...admin, id: "u1", role: "user" };
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

function adminApi(over: Partial<AdminApi> = {}): AdminApi {
  const done = vi.fn(async () => undefined);
  return {
    users: async () => [
      { id: "a1", email: "admin@example.com", displayName: "Admiral", role: "admin", banned: false, createdAt: "2026-12-01", campaigns: 0 },
      { id: "u2", email: "anna@example.com", displayName: "Anna", role: "user", banned: false, createdAt: "2026-12-02", campaigns: 2 },
    ],
    ban: done, unban: done, kick: done,
    campaigns: async () => [{ id: "c1", name: "Ledger of Ash", modeId: "crowns-and-blades", status: "active", round: 3, playerCount: 2, joinedCount: 2, isHost: false, createdAt: "", hostName: "Anna" }],
    archiveCampaign: done, deleteCampaign: done,
    feedback: async () => [{ id: "f1", kind: "bug", text: "The map flickers.", page: "atlas", createdAt: "2026-12-10T10:00:00.000Z", done: false, userName: "Anna" }],
    setFeedbackDone: done, deleteFeedback: done,
    settings: async () => ({ versionText: null, welcome: null, modeWip: {} }),
    saveSettings: vi.fn(async (p) => ({ versionText: null, welcome: null, modeWip: {}, ...p })),
    modes: async () => [{ id: "crowns-and-blades", name: { en: "Crowns and Blades", de: "Kronen und Klingen" }, wip: false, errors: [] }, { id: "broken", name: null, wip: false, errors: [{ file: "units.yaml", line: 12, path: "types", message: "Unknown faction" }] }],
    listContent: async () => [],
    saveContent: vi.fn(async () => undefined),
    deleteContent: done,
    ...over,
  };
}

const open = (api: AdminApi, who = admin) =>
  renderApp(
    <Routes>
      <Route path="/" element={<p>Menu</p>} />
      <Route path="/command" element={<Command />} />
    </Routes>,
    { backend: fakeBackend(who, { admin: api }), route: "/command" },
  );
const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
const type = async (label: string, value: string) => act(async () => fireEvent.change(screen.getByLabelText(label), { target: { value } }));

describe("command", () => {
  it("sends normal players back to the menu", async () => {
    open(adminApi(), user);
    expect(await screen.findByText("Menu")).toBeTruthy();
  });

  it("bans a user after confirming", async () => {
    const api = adminApi();
    open(api);
    const row = await screen.findByRole("listitem", { name: "Anna" });
    await click(within(row).getByRole("button", { name: "Ban" }));
    await click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ban" }));
    expect(api.ban).toHaveBeenCalledWith("u2");
  });

  it("marks feedback as done", async () => {
    const api = adminApi();
    open(api);
    await click(await screen.findByRole("tab", { name: "Ideas & bugs" }));
    const item = await screen.findByRole("listitem", { name: /The map flickers/ });
    await click(within(item).getByRole("button", { name: "Mark done" }));
    expect(api.setFeedbackDone).toHaveBeenCalledWith("f1", true);
  });

  it("saves a handbook entry in both languages", async () => {
    const api = adminApi();
    open(api);
    await click(await screen.findByRole("tab", { name: "Field Manual" }));
    await click(await screen.findByRole("button", { name: "New entry" }));
    await type("Id", "night-battles");
    await type("Question (English)", "Can we fight at night?");
    await type("Question (German)", "Können wir nachts kämpfen?");
    await type("Answer (English)", "Not yet.");
    await type("Answer (German)", "Noch nicht.");
    await click(screen.getByRole("button", { name: "Save entry" }));
    expect(api.saveContent).toHaveBeenCalledWith("handbook", { id: "night-battles", question: { en: "Can we fight at night?", de: "Können wir nachts kämpfen?" }, answer: { en: "Not yet.", de: "Noch nicht." }, tags: [], order: expect.any(Number) });
  });

  it("saves a roadmap item without a target (0.10.0)", async () => {
    const api = adminApi();
    open(api);
    await click(await screen.findByRole("tab", { name: "Field Manual" }));
    await click(await screen.findByRole("button", { name: "Roadmap" }));
    await click(await screen.findByRole("button", { name: "New entry" }));
    await type("Id", "night-battles");
    await type("Title (English)", "Night battles");
    await type("Title (German)", "Nachtschlachten");
    await type("Text (English)", "Fighting in the dark.");
    await type("Text (German)", "Kämpfen im Dunkeln.");
    await click(screen.getByRole("button", { name: "Save entry" }));
    expect(api.saveContent).toHaveBeenCalledWith("roadmap", expect.objectContaining({ id: "night-battles", target: "" }));
  });

  it("saves the welcome message and lists mode errors", async () => {
    const api = adminApi();
    open(api);
    await click(await screen.findByRole("tab", { name: "Administration" }));
    await screen.findByText(/units\.yaml:12/);
    await type("Welcome message (English)", "Welcome, commander!");
    await type("Welcome message (German)", "Willkommen, Feldherr!");
    await click(screen.getByRole("button", { name: "Save welcome message" }));
    expect(api.saveSettings).toHaveBeenCalledWith({ welcome: { en: "Welcome, commander!", de: "Willkommen, Feldherr!" } });
    expect(await screen.findByText(/units\.yaml:12/)).toBeTruthy();
    expect(screen.getByText(/Unknown faction/)).toBeTruthy();
  });
});
