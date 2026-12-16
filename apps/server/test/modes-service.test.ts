import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createModesService, type ModesService } from "../src/modes-service.js";

const REPO_MODES = join(import.meta.dirname, "..", "..", "..", "modes");
let svc: ModesService | undefined;
afterEach(() => svc?.close());

function tempModes(): string {
  const dir = mkdtempSync(join(tmpdir(), "wf-modes-"));
  cpSync(join(REPO_MODES, "crowns-and-blades"), join(dir, "crowns-and-blades"), { recursive: true });
  return dir;
}

async function waitFor(cond: () => boolean, ms = 4000) {
  const start = Date.now();
  while (!cond()) {
    if (Date.now() - start > ms) throw new Error("timeout");
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe("modes service", () => {
  it("loads every valid mode folder", () => {
    svc = createModesService(tempModes(), { watch: false });
    expect(svc.list().map((m) => m.id)).toEqual(["crowns-and-blades"]);
    expect(svc.get("crowns-and-blades")!.terrain.plains!.slots).toBe(2);
  });

  it("ships Burning Worlds 0.2.0 with 0.1.0 still selectable (0.1.1 no longer), and no load errors (0.13.0)", () => {
    svc = createModesService(REPO_MODES, { watch: false });
    expect(Object.values(svc.errors()).flat()).toEqual([]);
    const bw = svc.list().filter((m) => m.id.startsWith("burning-worlds")).map((m) => [m.id, m.data.meta.version]);
    expect(bw).toEqual([["burning-worlds", "0.2.0"], ["burning-worlds@0.1.0", "0.1.0"]]);
    expect(svc.get("burning-worlds")!.mapgen.variants!.burned).toBeDefined();
  });

  it("lists archived versions from versions/<version>/ next to the newest, newest first (0.12.0)", () => {
    const dir = tempModes();
    const old = join(dir, "crowns-and-blades", "versions", "0.0.9");
    cpSync(join(REPO_MODES, "crowns-and-blades"), old, { recursive: true, filter: (src) => !src.includes("versions") || src.endsWith("versions") === false });
    const modeFile = join(old, "mode.yaml");
    writeFileSync(modeFile, readFileSync(modeFile, "utf8").replace(/^version: .*$/m, 'version: "0.0.9"'));
    const terrain = join(old, "terrain.yaml");
    writeFileSync(terrain, readFileSync(terrain, "utf8").replace(/^(plains:[\s\S]*?slots: )2/m, "$13"));
    svc = createModesService(dir, { watch: false });
    expect(svc.list().map((m) => m.id)).toEqual(["crowns-and-blades", "crowns-and-blades@0.0.9"]);
    expect(svc.get("crowns-and-blades@0.0.9")!.meta.version).toBe("0.0.9");
    expect(svc.get("crowns-and-blades@0.0.9")!.terrain.plains!.slots).toBe(3);
    expect(svc.get("crowns-and-blades")!.terrain.plains!.slots).toBe(2);
  });

  it("refuses an archived folder whose version does not match its folder name", () => {
    const dir = tempModes();
    cpSync(join(REPO_MODES, "crowns-and-blades"), join(dir, "crowns-and-blades", "versions", "0.0.9"), { recursive: true });
    svc = createModesService(dir, { watch: false });
    expect(svc.list().map((m) => m.id)).toEqual(["crowns-and-blades"]);
    expect(svc.errors()["crowns-and-blades/versions/0.0.9"]![0]!.message).toMatch(/0\.0\.9/);
  });

  it("keeps the last valid data when a file breaks, and recovers when fixed", async () => {
    const dir = tempModes();
    svc = createModesService(dir, { watch: true });
    const file = join(dir, "crowns-and-blades", "terrain.yaml");
    const good = readFileSync(file, "utf8");
    writeFileSync(file, good.replace("slots: 2\n", 'slots: "x"\n'));
    await waitFor(() => (svc!.errors()["crowns-and-blades"]?.length ?? 0) > 0);
    const err = svc.errors()["crowns-and-blades"]![0]!;
    expect(err.file).toBe("terrain.yaml");
    expect(err.line).toBeGreaterThan(0);
    expect(svc.get("crowns-and-blades")!.terrain.plains!.slots).toBe(2);
    writeFileSync(file, good);
    await waitFor(() => (svc!.errors()["crowns-and-blades"]?.length ?? 0) === 0);
  });

  it("never lists a folder that was never valid", () => {
    const dir = tempModes();
    writeFileSync(join(dir, "crowns-and-blades", "rules.yaml"), "ap: [");
    svc = createModesService(dir, { watch: false });
    expect(svc.list()).toEqual([]);
    expect(svc.errors()["crowns-and-blades"]!.length).toBeGreaterThan(0);
  });
});
