import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Reads every *.yaml file of a mode folder into `{ "<name>.yaml": text }`. */
export function readModeDir(dir: string): Record<string, string> {
  return Object.fromEntries(
    readdirSync(dir)
      .filter((f) => f.endsWith(".yaml"))
      .map((f) => [f, readFileSync(join(dir, f), "utf8")]),
  );
}

export const CROWNS_DIR = join(import.meta.dirname, "..", "crowns-and-blades");
