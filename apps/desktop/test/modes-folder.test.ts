import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ensureModesFolder, readModeFolders } from "../src/modes-folder.js";

const BUNDLED = resolve(import.meta.dirname, "../../../modes");

describe("editable modes folder (Windows app)", () => {
  it("copies the shipped modes on first start and never overwrites edits", () => {
    const docs = mkdtempSync(join(tmpdir(), "wf-docs-"));
    const dir = ensureModesFolder(docs, BUNDLED);
    expect(dir).toBe(join(docs, "War-Forge", "modes"));
    const terrain = join(dir, "crowns-and-blades", "terrain.yaml");
    expect(existsSync(terrain)).toBe(true);
    expect(existsSync(join(dir, "crowns-and-blades", "logic"))).toBe(false);

    writeFileSync(terrain, "# my edit\n");
    ensureModesFolder(docs, BUNDLED);
    expect(readFileSync(terrain, "utf8")).toBe("# my edit\n");
  });

  it("reads every mode folder as file name → text", () => {
    const docs = mkdtempSync(join(tmpdir(), "wf-docs-"));
    const dir = ensureModesFolder(docs, BUNDLED);
    const folders = readModeFolders(dir);
    expect(Object.keys(folders)).toContain("crowns-and-blades");
    expect(folders["crowns-and-blades"]!["mode.yaml"]).toContain("crowns-and-blades");
  });
});
