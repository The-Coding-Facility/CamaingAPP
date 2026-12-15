import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "..", "..");
const SCAN = [join(ROOT, "modes"), join(ROOT, "apps", "client", "src")];
const DENY = [
  "warhammer", "games workshop", "necromunda", "crusade", "khorne", "nurgle", "tzeentch", "slaanesh", "skaven", "khemri",
  "bretonnia", "sigmar", "lizardmen", "warpstone", "warpstein", "astartes", "imperium of man", "star wars", "jedi", "sith",
  // 0.10.0 (Starfall)
  "warp", "space marines?", "adeptus", "forge world", "rogue trader", "astra militarum", "tyranids?", "necrons?", "aeldari",
  "genestealers?", "primarchs?", "emperor of mankind", "empire at war",
  // 0.11.0 (Burning Worlds)
  "goliaths?", "eschers?", "orlocks?", "van saar", "delaques?", "cawdor", "underhive", "palanites?", "helmawr", "spyrers?",
  "redemptionists?", "ratskins?", "hive primus", "ash wastes", "badzones?", "guilders?", "juves?",
];

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === "test" || f === "node_modules" ? [] : files(p);
    return [p];
  });
}

describe("trademark denylist", () => {
  it("finds no protected names in mode data or client code", () => {
    const hits: string[] = [];
    for (const dir of SCAN) {
      for (const file of files(dir)) {
        const text = readFileSync(file, "utf8").toLowerCase();
        for (const word of DENY) if (new RegExp(`\\b${word}\\b`).test(text)) hits.push(`${file}: ${word}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
