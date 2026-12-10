import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectAp, moveNextToCapital, openTab, prepare, recruitAtCapital, shot } from "./helpers.js";

const ROOT = resolve(import.meta.dirname, "..");
const PORT = 8791;
const BASE = `http://127.0.0.1:${PORT}`;
let server: ChildProcess;

test.beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "wf-e2e-"));
  const cfg = join(dir, "config.yaml");
  writeFileSync(cfg, `server:\n  host: 127.0.0.1\n  port: ${PORT}\n  publicUrl: ${BASE}\npaths:\n  data: ${dir}/data\n  modes: ${ROOT}/modes\n  public: ${ROOT}/apps/client/dist\n`);
  server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", join(ROOT, "apps/server/dist/server.js"), "--config", cfg], { stdio: "inherit" });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${BASE}/api/v1/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("server did not start");
});

test.afterAll(() => {
  server?.kill();
});

async function register(browser: Browser, theme: "scifi" | "fantasy", name: string, email: string, viewport = { width: 390, height: 844 }): Promise<Page> {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: viewport.width > 1000 ? 1 : 2 });
  const page = await ctx.newPage();
  await prepare(page, theme);
  await page.goto(`${BASE}/`);
  await page.getByRole("link", { name: "Create account" }).click();
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("a long secret");
  await page.getByLabel("Repeat password").fill("a long secret");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("link", { name: /Start campaign/ })).toBeVisible();
  return page;
}

for (const [i, layout] of [
  ["phone", { width: 390, height: 844 }],
  ["desktop", { width: 1440, height: 900 }],
] as const) {
  test(`two players over the server (${i})`, async ({ browser }) => {
    const n = i === "phone" ? 1 : 2;
    const host = await register(browser, n === 1 ? "scifi" : "fantasy", "Game Master", `host${n}@example.com`, layout);
    await host.getByRole("link", { name: /Start campaign/ }).click();
    await host.getByLabel("Campaign name").fill("Siege of the Ashen Vale");
    for (let s = 0; s < 2; s++) await host.getByRole("button", { name: "Next" }).click();
    // A fixed map: with a random one the capital may have no neighbour that costs 1 AP.
    await host.getByLabel("Map key").fill("MAP-20000-00GS2-HWYAE-G4M88");
    for (let s = 0; s < 2; s++) await host.getByRole("button", { name: "Next" }).click();
    await host.getByRole("button", { name: "Create campaign" }).click();
    const code = (await host.locator("code").filter({ hasText: /^[0-9A-Z]{4}-[0-9A-Z]{4}$/ }).first().textContent())!.trim();
    await shot(host, `remote-${i}-invite`);

    const anna = await register(browser, n === 1 ? "fantasy" : "scifi", "Anna", `anna${n}@example.com`, layout);
    await anna.getByRole("link", { name: /Join campaign/ }).click();
    await anna.getByLabel("Invite code").fill(code);
    await anna.getByRole("button", { name: "Find campaign" }).click();
    await anna.getByRole("radiogroup", { name: "Faction" }).getByRole("radio").first().check();
    await shot(anna, `remote-${i}-join`);
    await anna.getByRole("button", { name: "Join", exact: true }).click();
    await expect(anna.getByText("Waiting for the host to start the campaign.")).toBeVisible();

    await host.getByRole("button", { name: "Start campaign" }).click();
    await expect(host.getByRole("button", { name: "Next round" })).toBeVisible();

    await expect(anna.getByRole("button", { name: "Ready" })).toBeVisible();
    // No start army: Anna recruits her first unit; it stands at the capital next round.
    await recruitAtCapital(anna, "Spearmen");
    await host.getByRole("button", { name: "Next round" }).click();
    await expect(anna.getByText(/Round 2 ·/).first()).toBeVisible();
    await openTab(anna, "Atlas");
    await moveNextToCapital(anna);
    await expectAp(anna, 5);
    await anna.getByRole("button", { name: "Ready" }).click();
    await expect(anna.getByRole("button", { name: "Ready ✓" })).toBeVisible();
    await shot(anna, `remote-${i}-atlas`);

    await host.getByRole("button", { name: "Next round" }).click();
    await expect(anna.getByText(/Round 3 ·/).first()).toBeVisible();
    await shot(host, `remote-${i}-host`);
    await anna.getByRole("tab", { name: "Overview" }).click();
    await anna.waitForTimeout(900);
    await shot(anna, `remote-${i}-overview`);
  });
}
