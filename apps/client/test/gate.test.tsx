import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { Gate } from "../src/App.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, backendKind: "remote", serverUrl: "https://forge.example.com" }));

describe("session gate", () => {
  it("shows the menu while the server session is valid", async () => {
    useSettings.setState({ token: "tok" });
    renderApp(<Gate />, { backend: fakeBackend(user) });
    expect(await screen.findByText("Start campaign")).toBeTruthy();
  });

  it("goes back to the login screen when the session token is gone (expired or rejected)", async () => {
    useSettings.setState({ token: null });
    renderApp(<Gate />, { backend: fakeBackend(user) });
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeTruthy();
  });
});
