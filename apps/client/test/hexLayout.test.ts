import { describe, expect, it } from "vitest";
import { hexBounds, hexCorners, hexToPixel } from "../src/map/hexLayout.js";

describe("hex layout (pointy-top)", () => {
  it("puts the origin at 0,0", () => {
    expect(hexToPixel(0, 0, 10)).toEqual({ x: 0, y: 0 });
  });
  it("spaces neighbours by √3·size horizontally and 1.5·size vertically", () => {
    expect(hexToPixel(1, 0, 10).x).toBeCloseTo(17.32, 2);
    expect(hexToPixel(0, 1, 10)).toMatchObject({ y: 15 });
    expect(hexToPixel(0, 1, 10).x).toBeCloseTo(8.66, 2);
  });
  it("draws six corners", () => {
    expect(hexCorners(10).split(" ")).toHaveLength(6);
  });
  it("computes bounds around all hexes", () => {
    const b = hexBounds([{ q: 0, r: 0 }, { q: 2, r: 0 }], 10);
    expect(b.minX).toBeCloseTo(-8.66, 2);
    expect(b.maxX).toBeCloseTo(43.3, 1);
    expect(b.minY).toBe(-10);
    expect(b.maxY).toBe(10);
  });
});
