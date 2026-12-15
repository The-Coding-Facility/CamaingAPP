import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { APP_VERSION, DEFAULT_CONTENT, type ContentDto } from "@warforge/shared";
import type { CampaignDetail } from "@warforge/shared";
import { Gate } from "../src/App.js";
import { PlayersTab } from "../src/campaign/PlayersTab.js";
import { ApiError, type Backend, type User } from "../src/backend/types.js";
import { JoinScreen } from "../src/screens/JoinScreen.js";
import { MainMenu } from "../src/screens/MainMenu.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const me: User = { id: "u1", email: "me@example.com", displayName: "Admiral", role: "user" };
const content = (over: Partial<ContentDto> = {}): ContentDto => ({ ...DEFAULT_CONTENT, announcements: [], versionText: null, ...over });

const menu = (over: Partial<Backend> = {}) =>
  renderApp(
    <Routes>
      <Route path="/" element={<MainMenu />} />
      <Route path="/join" element={<JoinScreen />} />
    </Routes>,
    { backend: fakeBackend(me, over) },
  );
const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
const type = async (el: HTMLElement, value: string) => act(async () => fireEvent.change(el, { target: { value } }));

beforeEach(() => {
  useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, dismissedAnnouncements: [] });
});

describe("main menu shell", () => {
  it("sends an idea with the page it came from", async () => {
    const sendFeedback = vi.fn(async () => undefined);
    menu({ sendFeedback });
    await click(await screen.findByRole("button", { name: "Ideas & bugs" }));
    const sheet = await screen.findByRole("dialog");
    await click(within(sheet).getByRole("radio", { name: "Idea" }));
    await type(within(sheet).getByLabelText("Your message"), "More maps please");
    await click(within(sheet).getByRole("button", { name: "Send" }));
    expect(sendFeedback).toHaveBeenCalledWith({ kind: "idea", text: "More maps please", page: "menu" });
    expect(await screen.findByText("Thank you! Your message has arrived.")).toBeTruthy();
  });

  it("hides the feedback button in Test mode", async () => {
    menu({ kind: "local" });
    await screen.findByRole("button", { name: "Settings" });
    expect(screen.queryByRole("button", { name: "Ideas & bugs" })).toBeNull();
  });

  it("shows an announcement until it is dismissed, also after a restart", async () => {
    const getContent = async () => content({ announcements: [{ id: "n1", text: { en: "Server maintenance tonight", de: "Wartung heute Nacht" }, audience: "all", active: true, createdAt: "2026-12-10T10:00:00.000Z" }] });
    const first = menu({ getContent });
    const note = await screen.findByRole("status", { name: "Announcement" });
    expect(within(note).getByText("Server maintenance tonight")).toBeTruthy();
    await click(within(note).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("Server maintenance tonight")).toBeNull();
    first.unmount();
    menu({ getContent });
    await screen.findByRole("button", { name: "Settings" });
    await act(async () => undefined);
    expect(screen.queryByText("Server maintenance tonight")).toBeNull();
  });

  it("shows the admin's version text instead of the version number", async () => {
    menu({ getContent: async () => content({ versionText: "Season 2 beta" }) });
    expect((await screen.findAllByText(/Season 2 beta/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(new RegExp(APP_VERSION.replace(/\./g, "\\.")))).toBeNull();
  });

  it("opens Join with the code of an invitation filled in", async () => {
    const invitations = async () => [{ id: "i1", campaignId: "c1", campaignName: "Iron Coast", hostName: "Anna", inviteCode: "ABCD-EFGH", createdAt: "2026-12-10T10:00:00.000Z" }];
    menu({ invitations });
    const card = await screen.findByRole("region", { name: "Invitations" });
    expect(within(card).getByText("Anna invites you to Iron Coast")).toBeTruthy();
    await click(within(card).getByRole("link", { name: "Join" }));
    expect((await screen.findByLabelText<HTMLInputElement>("Invite code")).value).toBe("ABCD-EFGH");
  });

  it("asks for the e-mail when several players share a friend's name", async () => {
    const addFriend = vi.fn(async (by: { name: string } | { email: string }) => {
      if ("name" in by) throw new ApiError(409, "AMBIGUOUS_NAME", "several players");
      return { id: "u9", displayName: "Sam" };
    });
    menu({ addFriend });
    await click(await screen.findByRole("button", { name: "Settings" }));
    const sheet = await screen.findByRole("dialog");
    await click(within(sheet).getByRole("tab", { name: "Social" }));
    await type(within(sheet).getByLabelText("Friend's name"), "Sam");
    await click(within(sheet).getByRole("button", { name: "Add friend" }));
    const email = await within(sheet).findByLabelText("Friend's e-mail");
    await type(email, "sam@example.com");
    await click(within(sheet).getByRole("button", { name: "Add friend" }));
    expect(addFriend).toHaveBeenLastCalledWith({ email: "sam@example.com" });
  });
});

describe("welcome message", () => {
  it("greets a new player once after registering", async () => {
    let user: User | null = null;
    const register = vi.fn(async () => {
      user = { id: "u2", email: "new@example.com", displayName: "Newbie", role: "user" as const };
      return { ...user, welcome: { en: "Welcome to the Iron Coast server!", de: "Willkommen!" } };
    });
    // A real register call stores the session token; the fake one does not.
    useSettings.setState({ token: "session" });
    renderApp(<Gate />, { backend: fakeBackend(null, { me: async () => user, register }), route: "/register" });
    await type(await screen.findByLabelText("Display name"), "Newbie");
    await type(screen.getByLabelText("E-mail"), "new@example.com");
    await type(screen.getByLabelText("Password"), "secret-password");
    await type(screen.getByLabelText("Repeat password"), "secret-password");
    await click(screen.getByRole("button", { name: "Create account" }));
    const dialog = await screen.findByRole("dialog", { name: "Welcome" });
    expect(within(dialog).getByText("Welcome to the Iron Coast server!")).toBeTruthy();
    await click(within(dialog).getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.queryByText("Welcome to the Iron Coast server!")).toBeNull());
  });
});

describe("invite a friend", () => {
  const detail = { id: "c1", name: "Iron Coast", modeId: "m", status: "setup", round: 0, playerCount: 4, joinedCount: 1, isHost: true, createdAt: "", settings: {}, myPlayerId: null, inviteCode: "ABCD-EFGH", members: [{ userId: "u7", displayName: "Cara", playerId: "p1", factionId: "f", color: "#fff" }] } as unknown as CampaignDetail;

  it("lets the host invite friends who are not in the campaign yet", async () => {
    const inviteFriend = vi.fn(async () => undefined);
    const friends = async () => [{ id: "u5", displayName: "Bea" }, { id: "u7", displayName: "Cara" }];
    renderApp(<PlayersTab detail={detail} view={undefined} mode={undefined} busy={false} error={null} onStart={() => undefined} />, { backend: fakeBackend(me, { friends, inviteFriend }) });
    const box = await screen.findByRole("region", { name: "Invite a friend" });
    const bea = await within(box).findByRole("listitem", { name: "Bea" });
    expect(within(box).queryByRole("listitem", { name: "Cara" })).toBeNull();
    await click(within(bea).getByRole("button", { name: "Invite" }));
    expect(inviteFriend).toHaveBeenCalledWith("c1", "u5");
    expect(await within(bea).findByText("Invited")).toBeTruthy();
  });
});

describe("ideas & bugs inside a campaign (0.10.0)", () => {
  it("sends from the campaign with the tab it came from", async () => {
    const { realmState, renderCampaign, openCampaignTab } = await import("./campaign-harness.js");
    const sendFeedback = vi.fn(async () => undefined);
    renderCampaign(realmState(), "p1", { sendFeedback });
    await openCampaignTab("Armies");
    await click(await screen.findByRole("button", { name: "Ideas & bugs" }));
    const sheet = await screen.findByRole("dialog");
    await click(within(sheet).getByRole("radio", { name: "Bug" }));
    await type(within(sheet).getByLabelText("Your message"), "The army list jumps");
    await click(within(sheet).getByRole("button", { name: "Send" }));
    expect(sendFeedback).toHaveBeenCalledWith({ kind: "bug", text: "The army list jumps", page: "campaign/armies" });
  });
});
