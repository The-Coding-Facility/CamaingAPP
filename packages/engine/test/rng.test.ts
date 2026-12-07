import { describe, expect, it } from "vitest";
import { createRng, nextFloat, nextInt, pickWeighted, rollDie } from "../src/rng.js";

const seq = (seed: number, n = 100) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => nextFloat(rng));
};

describe("seeded rng", () => {
  it("repeats the same sequence for the same seed", () => {
    expect(seq(42)).toEqual(seq(42));
  });
  it("differs for another seed", () => {
    expect(seq(43)).not.toEqual(seq(42));
  });
  it("produces floats in [0,1)", () => {
    for (const v of seq(7, 1000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  it("keeps nextInt within bounds", () => {
    const rng = createRng(1);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) {
      const v = nextInt(rng, 3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(7);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7]);
  });
  it("advances its counter so state can be stored", () => {
    const rng = createRng(5);
    nextFloat(rng);
    nextFloat(rng);
    expect(rng.n).toBe(2);
    const copy = { ...rng };
    expect(nextFloat(copy)).toBe(nextFloat(rng));
  });
  it("picks by weight and never picks zero weight", () => {
    const rng = createRng(9);
    const counts = { a: 0, b: 0, c: 0 };
    for (let i = 0; i < 4000; i++) counts[pickWeighted(rng, [{ value: "a" as const, weight: 3 }, { value: "b" as const, weight: 1 }, { value: "c" as const, weight: 0 }])]++;
    expect(counts.c).toBe(0);
    expect(counts.a / counts.b).toBeGreaterThan(2.5);
    expect(counts.a / counts.b).toBeLessThan(3.5);
  });
  it("rolls dice from 1 to sides", () => {
    const rng = createRng(3);
    for (let i = 0; i < 500; i++) {
      const d = rollDie(rng, 6);
      expect(d).toBeGreaterThanOrEqual(1);
      expect(d).toBeLessThanOrEqual(6);
    }
  });
});
