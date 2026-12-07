import { describe, expect, it } from "vitest";
import { MAP_KEY_PATTERN, decodeMapKey, encodeMapKey, type MapParams } from "../src/mapkey.js";
import { RuleError } from "../src/errors.js";

const base: MapParams = {
  seed: 123456789,
  hexCount: 50,
  rivers: 2,
  ruins: true,
  camps: false,
  weights: { plains: 30, forest: 15, jungle: 5, swamp: 7, desert: 8, quicksand: 2, mountains: 10, high_mountains: 4, ruins: 4 },
};
const maxed: MapParams = {
  seed: 0xffffffff,
  hexCount: 1000,
  rivers: 15,
  ruins: false,
  camps: true,
  weights: { plains: 31, forest: 31, jungle: 31, swamp: 31, desert: 31, quicksand: 31, mountains: 31, high_mountains: 31, ruins: 31 },
};
const tiny: MapParams = { ...base, seed: 0, hexCount: 2, rivers: 0, weights: { ...base.weights, forest: 0, jungle: 0 } };

describe("map key", () => {
  it.each([base, maxed, tiny])("round-trips parameters (%#)", (p) => {
    const key = encodeMapKey(p);
    expect(key).toMatch(MAP_KEY_PATTERN);
    expect(decodeMapKey(key)).toEqual(p);
  });
  it("gives different keys for different seeds", () => {
    expect(encodeMapKey(base)).not.toBe(encodeMapKey({ ...base, seed: base.seed + 1 }));
  });
  it("accepts lower case input", () => {
    expect(decodeMapKey(encodeMapKey(base).toLowerCase())).toEqual(base);
  });
  it("rejects malformed keys", () => {
    expect(() => decodeMapKey("MAP-XXXX")).toThrow(RuleError);
    try {
      decodeMapKey("MAP-XXXX");
    } catch (e) {
      expect((e as RuleError).code).toBe("INVALID_MAP_KEY");
    }
  });
  it("rejects out-of-range parameters when encoding", () => {
    expect(() => encodeMapKey({ ...base, hexCount: 1001 })).toThrow(RuleError);
    expect(() => encodeMapKey({ ...base, weights: { ...base.weights, plains: 32 } })).toThrow(RuleError);
  });
});
