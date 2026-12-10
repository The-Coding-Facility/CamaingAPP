import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { prepare, shot } from "./helpers.js";

const ROOT = resolve(import.meta.dirname, "..");
const LOCAL = "http://127.0.0.1:4173/";

async function testMode(page: Page, theme: "scifi" | "fantasy", extra: Record<string, unknown> = {}) {
  await prepare(page, theme, extra);
  await page.goto(LOCAL);
  await page.getByRole("button", { name: /Test mode/ }).click();
  await expect(page.getByRole("link", { name: /Start campaign/ })).toBeVisible();
}

for (const theme of ["scifi", "fantasy"] as const) {
  test(`Field Manual and tutorials (${theme})`, async ({ page }) => {
    await testMode(page, theme);
    // The menu's tip shows on the first visit only.
    const tip = page.getByRole("complementary", { name: "Welcome to War-Forge" });
    await expect(tip).toBeVisible();
    await shot(page, `shell-${theme}-tip`);
    await tip.getByRole("button", { name: "Got it" }).click();
    await expect(tip).toBeHidden();
    await page.getByRole("link", { name: /Field Manual/ }).click();
    await expect(page.getByRole("complementary", { name: "The Field Manual" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search the handbook" }).fill("harvest");
    const list = page.getByRole("list", { name: "Handbook" });
    await list.getByRole("button", { name: /When do I get resources/ }).click();
    await expect(list.getByText(/Farms harvest by season/)).toBeVisible();
    await shot(page, `shell-${theme}-manual`);
    await page.getByRole("tab", { name: "Roadmap" }).click();
    await expect(page.getByText("Foundation").first()).toBeVisible();
    await shot(page, `shell-${theme}-roadmap`);
    await page.getByRole("button", { name: "Back" }).click();
    await page.reload();
    await expect(page.getByRole("link", { name: /Start campaign/ })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Welcome to War-Forge" })).toBeHidden();
    // "?" brings it back.
    await page.getByRole("button", { name: "Show tips" }).click();
    await expect(page.getByRole("complementary", { name: "Welcome to War-Forge" })).toBeVisible();
  });

  test(`Pass & Play with a PIN (${theme}, phone)`, async ({ page }) => {
    await testMode(page, theme, { tutorials: "off" });
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Kitchen Table");
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByRole("radio", { name: "Pass & Play" }).check();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByLabel("PIN (optional) for player 2").fill("4321");
    await shot(page, `shell-${theme}-pass-setup`);
    await page.getByRole("button", { name: "Create campaign" }).click();

    let hand = page.getByRole("dialog", { name: "Pass the device to Anna" });
    await expect(hand).toBeVisible();
    await expect(page.getByLabel("View as")).toBeHidden();
    await shot(page, `shell-${theme}-handover`);
    await hand.getByRole("button", { name: "I am Anna" }).click();
    await expect(page.getByText("Anna's turn")).toBeVisible();
    await page.getByRole("button", { name: "Ready", exact: true }).click();

    hand = page.getByRole("dialog", { name: "Pass the device to Brand" });
    await expect(hand).toBeVisible();
    await hand.getByLabel("PIN").fill("1111");
    await hand.getByRole("button", { name: "I am Brand" }).click();
    await expect(hand.getByText("Wrong PIN. Try again.")).toBeVisible();
    await shot(page, `shell-${theme}-pin`);
    await hand.getByLabel("PIN").fill("4321");
    await hand.getByRole("button", { name: "I am Brand" }).click();
    await expect(page.getByText("Brand's turn")).toBeVisible();
    await page.getByRole("button", { name: "Ready", exact: true }).click();

    hand = page.getByRole("dialog", { name: "Pass the device to the host" });
    await hand.getByRole("button", { name: "I am the host" }).click();
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page.getByRole("dialog", { name: "Pass the device to Anna" })).toBeVisible();
    // A reload must not reveal Anna's realm either.
    await page.reload();
    await expect(page.getByRole("dialog", { name: "Pass the device to Anna" })).toBeVisible();
  });
}

test.describe("on a server", () => {
  const PORT = 8792;
  const BASE = `http://127.0.0.1:${PORT}`;
  let server: ChildProcess;

  test.beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "wf-e2e-shell-"));
    const cfg = join(dir, "config.yaml");
    writeFileSync(cfg, `server:\n  host: 127.0.0.1\n  port: ${PORT}\n  publicUrl: ${BASE}\npaths:\n  data: ${dir}/data\n  modes: ${ROOT}/modes\n  public: ${ROOT}/apps/client/dist\n`);
    const admin = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", join(ROOT, "apps/server/dist/cli.js"), "create-admin", "--email", "admiral@example.com", "--password", "a long secret", "--name", "Admiral", "--config", cfg], { encoding: "utf8" });
    if (admin.status !== 0) throw new Error(`create-admin failed: ${admin.stderr}`);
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

  test("a player reports a bug, the admin reads it and bans him", async ({ browser }) => {
    const bea = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
    await prepare(bea, "scifi", { tutorials: "off" });
    await bea.goto(`${BASE}/`);
    await bea.getByRole("link", { name: "Create account" }).click();
    await bea.getByLabel("Display name").fill("Bea");
    await bea.getByLabel("E-mail").fill("bea@example.com");
    await bea.getByLabel("Password", { exact: true }).fill("a long secret");
    await bea.getByLabel("Repeat password").fill("a long secret");
    await bea.getByRole("button", { name: "Create account" }).click();
    await bea.getByRole("button", { name: "Ideas & bugs" }).click();
    const sheet = bea.getByRole("dialog", { name: "Ideas & bugs" });
    await sheet.getByLabel("Your message").fill("The map flickers when I zoom.");
    await shot(bea, "shell-feedback");
    await sheet.getByRole("button", { name: "Send" }).click();
    await expect(sheet.getByText("Thank you! Your message has arrived.")).toBeVisible();

    const admin = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await prepare(admin, "fantasy", { tutorials: "off" });
    await admin.goto(`${BASE}/`);
    await admin.getByLabel("E-mail").fill("admiral@example.com");
    await admin.getByLabel("Password").fill("a long secret");
    await admin.getByRole("button", { name: "Log in" }).click();
    await admin.getByRole("link", { name: /Command/ }).click();
    await admin.getByRole("tab", { name: "Ideas & bugs" }).click();
    await expect(admin.getByRole("listitem", { name: "The map flickers when I zoom." })).toBeVisible();
    await shot(admin, "shell-command-feedback");
    await admin.getByRole("tab", { name: "Users" }).click();
    const row = admin.getByRole("listitem", { name: "Bea" });
    await row.getByRole("button", { name: "Ban" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Ban" }).click();
    await expect(row.getByText("Banned")).toBeVisible();
    await shot(admin, "shell-command-users");

    // Bea's session is gone: she is back on the account screens, and logging in is refused.
    await bea.goto(`${BASE}/`);
    await bea.reload();
    await expect(bea.getByRole("button", { name: "Log in" })).toBeVisible();
    await bea.getByLabel("E-mail").fill("bea@example.com");
    await bea.getByLabel("Password").fill("a long secret");
    await bea.getByRole("button", { name: "Log in" }).click();
    await expect(bea.getByText("This account is blocked. Ask your server admin.")).toBeVisible();
  });
});
