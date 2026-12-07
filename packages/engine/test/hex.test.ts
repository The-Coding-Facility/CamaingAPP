import { describe, expect, it } from "vitest";
import { axialKey, distance, neighbors } from "../src/hex.js";

describe("hex math", () => {
  it("measures axial distance", () => {
    expect(distance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    expect(distance({ q: 1, r: 1 }, { q: 1, r: 1 })).toBe(0);
    expect(distance({ q: -2, r: 3 }, { q: 1, r: -1 })).toBe(4);
  });
  it("returns six distinct neighbors at distance 1", () => {
    const origin = { q: 3, r: -2 };
    const ns = neighbors(origin);
    expect(ns).toHaveLength(6);
    expect(new Set(ns.map(axialKey)).size).toBe(6);
    for (const n of ns) expect(distance(origin, n)).toBe(1);
  });
  it("keys coordinates as q,r", () => {
    expect(axialKey({ q: -1, r: 4 })).toBe("-1,4");
  });
});
