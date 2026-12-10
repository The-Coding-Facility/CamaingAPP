import { describe, expect, it } from "vitest";
import deCore from "../src/i18n/de.json" with { type: "json" };
import deGame from "../src/i18n/de-game.json" with { type: "json" };
import enCore from "../src/i18n/en.json" with { type: "json" };
import enGame from "../src/i18n/en-game.json" with { type: "json" };

// Core texts ship with the app, game texts load with the game screens; together they are one set.
const en = { ...enCore, ...enGame };
const de = { ...deCore, ...deGame };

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

describe("text parts", () => {
  it("core and game texts do not overlap and both languages split the same way", () => {
    expect(Object.keys(enCore).filter((k) => k in enGame)).toEqual([]);
    expect(Object.keys(deCore).sort()).toEqual(Object.keys(enCore).sort());
    expect(Object.keys(deGame).sort()).toEqual(Object.keys(enGame).sort());
  });

  it("everything the first screen shows is in the core texts", async () => {
    const { existsSync, readFileSync } = await import("node:fs");
    const { dirname, join, resolve } = await import("node:path");
    const src = join(import.meta.dirname, "../src");
    // Follow the static imports from main.tsx: that is what the first download contains.
    const seen = new Set<string>();
    const queue = [join(src, "main.tsx")];
    while (queue.length) {
      const file = queue.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/^import\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)\.js";/gm)) {
        const base = resolve(dirname(file), m[1]!);
        const next = [`${base}.ts`, `${base}.tsx`].find((p) => existsSync(p));
        if (next) queue.push(next);
      }
    }
    const missing: string[] = [];
    for (const file of seen) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/\bt\(\s*[`"]([A-Za-z0-9_]+)\./g)) if (!(m[1]! in enCore)) missing.push(`${file.slice(src.length + 1)}: ${m[1]}`);
    }
    expect(seen.size).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });
});

describe("no hard-coded words", () => {
  /** Attribute texts that are format examples or numbers, not words. */
  const allowed = /^(XXXX-XXXX|MAP-[A-Z0-9-…]*|[\d\s.,;:+\-–—/×%]*)$/;

  it("labels, titles, alt texts and placeholders come from the translations", async () => {
    const { readdirSync, readFileSync, statSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(import.meta.dirname, "../src");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) files.push(p);
      }
    };
    walk(root);
    const found: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/\b(aria-label|title|alt|placeholder)=(?:"([^"]*)"|\{\s*"([^"]*)"\s*\}|\{\s*`([^`$]*)`\s*\})/g)) {
        const value = m[2] ?? m[3] ?? m[4] ?? "";
        if (!allowed.test(value)) found.push(`${file.slice(root.length + 1)}: ${m[1]}="${value}"`);
      }
    }
    expect(found).toEqual([]);
  });
});

describe("shipped game modes", () => {
  it("have German for every text", async () => {
    const { loadMode } = await import("@warforge/modes");
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const modesDir = join(import.meta.dirname, "../../../modes");
    const missing: string[] = [];
    // Mode folders hold a mode.yaml (modes/test holds the mode tests).
    for (const folder of readdirSync(modesDir, { withFileTypes: true }).filter((d) => d.isDirectory() && readdirSync(join(modesDir, d.name)).includes("mode.yaml"))) {
      const dir = join(modesDir, folder.name);
      const files = Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
      const res = loadMode(files);
      if (!res.ok) throw new Error(`${folder.name} does not load`);
      const walk = (v: unknown, path: string) => {
        if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
        else if (v && typeof v === "object") {
          const o = v as Record<string, unknown>;
          if (typeof o.en === "string" && !(typeof o.de === "string" && o.de.trim())) missing.push(`${folder.name}: ${path}`);
          for (const [k, x] of Object.entries(o)) walk(x, path ? `${path}.${k}` : k);
        }
      };
      walk(res.mode, "");
    }
    expect(missing).toEqual([]);
  });
});
