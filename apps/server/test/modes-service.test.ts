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
