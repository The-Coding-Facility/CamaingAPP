import { afterEach, describe, expect, it, vi } from "vitest";
import { warmUp } from "../src/state/prefetch.js";

afterEach(() => vi.useRealTimers());

describe("background download of the game screens", () => {
  it("starts once the first screen is up, not before", async () => {
    vi.useFakeTimers();
    const a = vi.fn(async () => undefined);
    const b = vi.fn(async () => undefined);
    warmUp([a, b]);
    expect(a).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it("does not mind a failed download (offline)", async () => {
    vi.useFakeTimers();
    const failing = vi.fn(async () => {
      throw new Error("offline");
    });
    const ok = vi.fn(async () => undefined);
    warmUp([failing, ok]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(ok).toHaveBeenCalledTimes(1);
  });
});
