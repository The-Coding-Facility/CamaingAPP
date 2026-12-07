import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json" with { type: "json" };
import de from "../src/i18n/de.json" with { type: "json" };

function flatten(obj: object, prefix = ""): Record<string, unknown> {
  return Object.entries(obj).reduce<Record<string, unknown>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") Object.assign(acc, flatten(v as object, key));
    else acc[key] = v;
    return acc;
  }, {});
}

describe("translations", () => {
  const fe = flatten(en);
  const fd = flatten(de);

  it("have the same keys in English and German", () => {
    expect(Object.keys(fd).sort()).toEqual(Object.keys(fe).sort());
  });

  it("have no empty values", () => {
    for (const [k, v] of [...Object.entries(fe), ...Object.entries(fd)]) {
      expect(typeof v === "string" && v.trim().length > 0, k).toBe(true);
    }
  });

  it("contain no protected franchise names", () => {
    const text = JSON.stringify([en, de]).toLowerCase();
    for (const word of ["warhammer", "games workshop", "star wars", "lucasfilm", "space marine", "jedi", "sith"]) expect(text).not.toContain(word);
  });
});
