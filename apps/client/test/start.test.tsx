import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StartScreen } from "../src/screens/StartScreen.js";
import { useSettings } from "../src/state/settings.js";
import { renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", serverUrl: null, backendKind: null, token: null }));
afterEach(() => vi.unstubAllGlobals());

describe("start screen", () => {
  it("explains an invalid server address", async () => {
    renderApp(<StartScreen />);
    fireEvent.change(screen.getByLabelText("Server address"), { target: { value: "foo" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Connect" })));
    expect(await screen.findByText(/not a valid server address/i)).toBeTruthy();
  });

  it("explains an unreachable server and keeps Test mode available", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    renderApp(<StartScreen />);
    fireEvent.change(screen.getByLabelText("Server address"), { target: { value: "forge.example.com" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Connect" })));
    expect(await screen.findByText(/cannot be reached/i)).toBeTruthy();
    const local = screen.getByRole("button", { name: /Test mode/i }) as HTMLButtonElement;
    expect(local.disabled).toBe(false);
  });

  it("remembers a working server", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: true, version: "0.1.0", app: "warforge" }))));
    renderApp(<StartScreen />);
    fireEvent.change(screen.getByLabelText("Server address"), { target: { value: "forge.example.com" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Connect" })));
    expect(useSettings.getState().serverUrl).toBe("https://forge.example.com");
    expect(useSettings.getState().backendKind).toBe("remote");
  });
});
