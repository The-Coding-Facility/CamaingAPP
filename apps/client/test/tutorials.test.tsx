import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { User } from "../src/backend/types.js";
import { JoinScreen } from "../src/screens/JoinScreen.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const me: User = { id: "u1", email: "me@example.com", displayName: "Admiral", role: "user" };
const join = () => renderApp(<JoinScreen />, { backend: fakeBackend(me), route: "/join" });
const settle = () => act(async () => undefined);

beforeEach(() => {
  useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "normal", seenTutorials: [] });
});

describe("tutorials", () => {
  it("shows a page's tip on the first visit only (normal)", async () => {
    const first = join();
    const tip = await screen.findByRole("complementary", { name: "Joining" });
    expect(within(tip).getByText(/Enter the invite code from your host/)).toBeTruthy();
    first.unmount();
    join();
    await screen.findByRole("button", { name: "Show tips" });
    await settle();
    expect(screen.queryByRole("complementary", { name: "Joining" })).toBeNull();
  });

  it("shows the tip on every visit (always)", async () => {
    useSettings.setState({ tutorials: "always", seenTutorials: ["join"] });
    join();
    expect(await screen.findByRole("complementary", { name: "Joining" })).toBeTruthy();
  });

  it("never opens by itself (off), but the ? button shows it", async () => {
    useSettings.setState({ tutorials: "off" });
    join();
    const help = await screen.findByRole("button", { name: "Show tips" });
    await settle();
    expect(screen.queryByRole("complementary", { name: "Joining" })).toBeNull();
    await act(async () => fireEvent.click(help));
    expect(await screen.findByRole("complementary", { name: "Joining" })).toBeTruthy();
  });

  it("closes with Got it and comes back with ?", async () => {
    join();
    const tip = await screen.findByRole("complementary", { name: "Joining" });
    await act(async () => fireEvent.click(within(tip).getByRole("button", { name: "Got it" })));
    await waitFor(() => expect(screen.queryByRole("complementary", { name: "Joining" })).toBeNull());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Show tips" })));
    expect(await screen.findByRole("complementary", { name: "Joining" })).toBeTruthy();
  });

  it("speaks German when the app does", async () => {
    useSettings.setState({ language: "de" });
    join();
    const tip = await screen.findByRole("complementary", { name: "Beitreten" });
    expect(within(tip).getByText(/Gib den Einladungscode/)).toBeTruthy();
  });
});
