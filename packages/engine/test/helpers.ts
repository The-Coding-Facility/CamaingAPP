import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadMode, type ModeData } from "@warforge/modes";

const CROWNS = join(import.meta.dirname, "..", "..", "..", "modes", "crowns-and-blades");

let cached: ModeData | undefined;
/** The real Crowns and Blades data, loaded once per test file. */
export function crowns(): ModeData {
  if (cached) return cached;
  const files = Object.fromEntries(readdirSync(CROWNS).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(CROWNS, f), "utf8")]));
  const res = loadMode(files);
  if (!res.ok) throw new Error(JSON.stringify(res.errors));
  cached = res.mode;
  return cached;
}
