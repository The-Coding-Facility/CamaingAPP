import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RoundBanner } from "../src/campaign/RoundBanner.js";
import { useRolled } from "../src/campaign/useRolled.js";
import { AnimatedNumber } from "../src/components/AnimatedNumber.js";
import { initI18n } from "../src/i18n/index.js";
import { useSettings } from "../src/state/settings.js";
import { useWakeLock } from "../src/state/wake-lock.js";
import { ThemeProvider } from "../src/theme/ThemeProvider.js";

const inTheme = (ui: React.ReactNode) => <ThemeProvider>{ui}</ThemeProvider>;

beforeEach(() => {
  useSettings.setState({ language: "en", theme: "scifi", reduceMotion: false, sound: false, battleMode: false });
  initI18n("en");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("round banner", () => {
  it("announces a new round", async () => {
    const r = render(inTheme(<RoundBanner round={1} season="Spring" />));
    expect(screen.queryByText("Round 2 · Spring")).toBeNull();
    r.rerender(inTheme(<RoundBanner round={2} season="Spring" />));
    expect(await screen.findByText("Round 2 · Spring")).toBeTruthy();
  });

  it("stays away with reduced motion", async () => {
    useSettings.setState({ reduceMotion: true });
    const r = render(inTheme(<RoundBanner round={1} season="Spring" />));
    r.rerender(inTheme(<RoundBanner round={2} season="Spring" />));
    await act(async () => undefined);
    expect(screen.queryByText("Round 2 · Spring")).toBeNull();
  });
});

describe("animated number", () => {
  it("ends at the new value", async () => {
    const r = render(inTheme(<AnimatedNumber value={10} />));
    expect(screen.getByText("10")).toBeTruthy();
    r.rerender(inTheme(<AnimatedNumber value={50} />));
    await waitFor(() => expect(screen.getByText("50")).toBeTruthy(), { timeout: 5000 });
  });

  it("keeps counting from where it is to the newest value (0.10.0)", () => {
    let now = 0;
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("performance", { now: () => now });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    const tick = (ms: number) => {
      now += ms;
      const due = frames.splice(0);
      act(() => due.forEach((cb) => cb(now)));
    };
    const shown = () => Number(document.body.textContent);
    const r = render(inTheme(<AnimatedNumber value={0} duration={1000} />));
    r.rerender(inTheme(<AnimatedNumber value={100} duration={1000} />));
    tick(500);
    const middle = shown();
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeLessThan(100);
    r.rerender(inTheme(<AnimatedNumber value={200} duration={1000} />));
    expect(shown()).toBe(middle);
    tick(100);
    expect(shown()).toBeGreaterThanOrEqual(middle);
    expect(shown()).toBeLessThan(200);
    tick(1000);
    expect(shown()).toBe(200);
  });
});

describe("battle mode wake lock", () => {
  function fakeWakeLock() {
    const release = vi.fn(async () => undefined);
    const request = vi.fn(async () => ({ release, released: false, addEventListener: () => undefined }));
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
    return { request, release };
  }

  it("keeps the screen on while battle mode is on", async () => {
    const { request, release } = fakeWakeLock();
    const h = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } });
    await waitFor(() => expect(request).toHaveBeenCalledWith("screen"));
    h.rerender({ on: false });
    await waitFor(() => expect(release).toHaveBeenCalled());
  });

  it("asks again when the page comes back", async () => {
    const { request } = fakeWakeLock();
    renderHook(() => useWakeLock(true));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });
});

describe("rolling dice", () => {
  it("rolls for a moment before showing a new result", async () => {
    const h = renderHook(({ v }: { v: number | undefined }) => useRolled(v, 6), { initialProps: { v: undefined as number | undefined }, wrapper: ({ children }) => inTheme(children) });
    expect(h.result.current).toEqual({ shown: undefined, rolling: false });
    h.rerender({ v: 4 });
    expect(h.result.current.rolling).toBe(true);
    await waitFor(() => expect(h.result.current).toEqual({ shown: 4, rolling: false }), { timeout: 2000 });
  });

  it("shows results that were already there without rolling", () => {
    const h = renderHook(() => useRolled(5, 6), { wrapper: ({ children }) => inTheme(children) });
    expect(h.result.current).toEqual({ shown: 5, rolling: false });
  });
});
