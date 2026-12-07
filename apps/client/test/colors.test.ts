import { describe, expect, it } from "vitest";
import type { FieldView } from "@warforge/engine";
import { fieldFill } from "../src/map/colors.js";

const field = (over: Partial<FieldView>): FieldView => ({ id: "0,0", q: 0, r: 0, terrain: "plains", visibility: "visible", ownerId: null, control: 0, stage: "natural", road: false, buildings: [], camp: false, ...over });
const colors = { p1: "#e8545b", p2: "#5b8fd1" };
const terrain = { plains: "#8a8a4a" };

describe("field colors", () => {
  it("diplomatic view: own green, enemy red, neutral grey, unexplored black", () => {
    expect(fieldFill(field({ ownerId: "p1", stage: "claimed" }), "diplomatic", "p1", colors, terrain).fill).toBe("#9be59b");
    expect(fieldFill(field({ ownerId: "p2", stage: "claimed" }), "diplomatic", "p1", colors, terrain).fill).toBe("#e5484d");
    expect(fieldFill(field({}), "diplomatic", "p1", colors, terrain).fill).toBe("#7d7570");
    expect(fieldFill(field({ visibility: "unexplored", terrain: "unknown", ownerId: "unknown" }), "diplomatic", "p1", colors, terrain).fill).toBe("#000000");
  });

  it("economic view: own claimed red, built yellow, full or capital green, everything else faded", () => {
    expect(fieldFill(field({ ownerId: "p1", stage: "claimed" }), "economic", "p1", colors, terrain).fill).toBe("#e5484d");
    expect(fieldFill(field({ ownerId: "p1", stage: "built" }), "economic", "p1", colors, terrain).fill).toBe("#e2c044");
    expect(fieldFill(field({ ownerId: "p1", stage: "full" }), "economic", "p1", colors, terrain).fill).toBe("#4fbf6a");
    expect(fieldFill(field({ ownerId: "p1", stage: "claimed", buildings: [{ id: "b1", typeId: "capital", level: "fortified_city", extensions: [] }] }), "economic", "p1", colors, terrain).fill).toBe("#4fbf6a");
    expect(fieldFill(field({ ownerId: "p2", stage: "built" }), "economic", "p1", colors, terrain).opacity).toBe(0.3);
  });

  it("normal view: terrain colour, owner tint light when claimed and strong when built", () => {
    expect(fieldFill(field({}), "normal", "p1", colors, terrain).fill).toBe("#8a8a4a");
    const claimed = fieldFill(field({ ownerId: "p2", stage: "claimed" }), "normal", "p1", colors, terrain);
    const built = fieldFill(field({ ownerId: "p2", stage: "built" }), "normal", "p1", colors, terrain);
    expect(claimed.stroke).toBe("#5b8fd1");
    expect(claimed.fill).not.toBe(built.fill);
  });
});
