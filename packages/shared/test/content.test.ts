import { describe, expect, it } from "vitest";
import { CONTENT_SCHEMAS, DEFAULT_CONTENT, TUTORIAL_PAGES } from "../src/index.js";

describe("default content", () => {
  for (const kind of ["handbook", "roadmap", "notes", "tutorials"] as const) {
    it(`${kind}: every item is valid and ids are unique`, () => {
      const items = DEFAULT_CONTENT[kind];
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) expect(() => CONTENT_SCHEMAS[kind].parse(item), JSON.stringify(item).slice(0, 60)).not.toThrow();
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    });
  }

  it("has a tutorial for every page, at least 12 handbook entries and notes up to 0.5.0", () => {
    expect(DEFAULT_CONTENT.tutorials.map((t) => t.id).sort()).toEqual([...TUTORIAL_PAGES].sort());
    expect(DEFAULT_CONTENT.handbook.length).toBeGreaterThanOrEqual(12);
    expect(DEFAULT_CONTENT.notes.map((n) => n.version)).toContain("0.7.0");
    expect(DEFAULT_CONTENT.notes[0]!.version).toBe("0.13.0");
    expect(DEFAULT_CONTENT.notes.map((n) => n.version)).toContain("0.10.0");
    expect(DEFAULT_CONTENT.notes.map((n) => n.version)).toContain("0.9.0");
    for (const id of ["starfall", "wagon-start", "food-ships", "operations", "morale", "burning-worlds", "mode-versions", "field-window", "purchase-approval", "price-list", "neutrals", "burned", "faction-config", "faction-types"]) expect(DEFAULT_CONTENT.handbook.some((e) => e.id === id), id).toBe(true);
    expect(DEFAULT_CONTENT.roadmap.find((r) => r.id === "second-mode")).toMatchObject({ status: "done", target: "0.10" });
    expect(DEFAULT_CONTENT.notes.map((n) => n.version)).toContain("0.8.0");
    expect(DEFAULT_CONTENT.handbook.find((e) => e.id === "building-cards")!.answer.de).toMatch(/Hammer/);
    expect(DEFAULT_CONTENT.handbook.find((e) => e.id === "edicts")!.answer.en).toMatch(/Close Borders/);
    const claiming = DEFAULT_CONTENT.handbook.find((e) => e.id === "claiming")!.answer;
    expect(claiming.en).toMatch(/25 %/);
    expect(claiming.en).toMatch(/force/);
    expect(claiming.de).toMatch(/25 %/);
    expect(DEFAULT_CONTENT.handbook.some((e) => e.id === "research-info")).toBe(true);
    expect(DEFAULT_CONTENT.tutorials.find((t) => t.id === "diplomacy")!.text.en).toMatch(/embass/i);
  });

  it("names no protected franchises", () => {
    const text = JSON.stringify(DEFAULT_CONTENT).toLowerCase();
    for (const word of ["warhammer", "games workshop", "star wars", "lucasfilm"]) expect(text).not.toContain(word);
  });
});

describe("roadmap items (0.10.0)", () => {
  it("may leave the target version empty", () => {
    const item = { id: "someday", order: 9, status: "idea", target: "", title: { en: "Someday", de: "Irgendwann" }, text: { en: "Later.", de: "Später." } };
    expect(CONTENT_SCHEMAS.roadmap.parse(item).target).toBe("");
    expect(CONTENT_SCHEMAS.roadmap.parse({ ...item, target: "  " }).target).toBe("");
  });
});
