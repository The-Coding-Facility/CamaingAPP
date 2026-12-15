import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** Creates a two-player Test-mode Burning Worlds campaign. */
async function createCampaign(page: Page, name: string) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: /Test mode/ }).click();
  await page.getByRole("link", { name: /Start campaign/ }).click();
  await page.getByLabel("Campaign name").fill(name);
  await page.getByRole("radio", { name: /^Burning Worlds/ }).check();
  await page.getByRole("button", { name: "Next" }).click();
  // No merchants and no diplomacy in this mode: the wizard does not ask about them.
  await expect(page.getByLabel("Merchant threshold")).toHaveCount(0);
  await expect(page.getByLabel("Advanced diplomacy")).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Anna");
  await page.getByLabel("Name 2").fill("Brand");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
}

const viewAs = (page: Page, name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

/** 0.11.0 on a phone: a Burning Worlds gang — Credits only, one building per territory, research with Credits. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`Burning Worlds: territories, one building each, research with Credits (${theme})`, async ({ page }) => {
    test.setTimeout(180_000);
    await prepare(page, theme);
    await createCampaign(page, "Ash and Iron");
    await viewAs(page, "Anna");

    // Credits are the only resource; no pages for diplomacy, edicts, abilities or the market.
    await openTab(page, "Overview");
    await expect(page.getByRole("listitem", { name: "Credits" })).toBeVisible();
    await expect(page.getByText(/Population/)).toHaveCount(0);
    const sections = page.getByRole("tablist", { name: "Sections" });
    await sections.getByRole("tab", { name: "Realm", exact: true }).click();
    const realm = page.getByRole("tablist", { name: "Realm", exact: true });
    await expect(realm.getByRole("tab")).toHaveText(["Economy", "Research"]);
    await sections.getByRole("tab", { name: "Court", exact: true }).click();
    await expect(page.getByRole("tablist", { name: "Court", exact: true }).getByRole("tab", { name: "Diplomacy" })).toHaveCount(0);

    // The hideout fills its own territory; the two territories next to it take one building each.
    await openTab(page, "Atlas");
    const own = page.locator('g[role="button"][aria-label^="Territory "][aria-label$=" · Yours"]');
    await expect(own).toHaveCount(3);
    await expect(page.locator("[data-page]")).toHaveCount(1);
    await page.waitForTimeout(400);
    await shot(page, `stage11-${theme}-map`);
    let built = false;
    for (let i = 0; i < 3 && !built; i++) {
      const field = own.nth(i);
      const label = (await field.getAttribute("aria-label"))!.split(" · ")[0]!;
      await field.click();
      const sheet = page.getByRole("region", { name: label });
      const build = sheet.getByRole("button", { name: "Build here" });
      if ((await build.count()) === 0) continue;
      await build.click();
      await expect(page.getByText("+40 Credits per round").first()).toBeVisible();
      await expect(page.getByText(/^Build on Territory -?\d+,-?\d+$/)).toBeVisible();
      await page.waitForTimeout(400);
      await shot(page, `stage11-${theme}-build`);
      await page.getByRole("button", { name: "Build Dive bar" }).click();
      await expect(page.getByRole("button", { name: "Build Dive bar" })).toBeHidden();
      await field.click();
      await expect(sheet.getByRole("button", { name: "Build here" })).toHaveCount(0);
      built = true;
    }
    expect(built).toBe(true);

    // Research is paid with Credits.
    await openTab(page, "Research");
    const node = page.getByRole("listitem", { name: "Fortified hideout" });
    await expect(node.getByText("300 Credits")).toBeVisible();
    await node.getByRole("button", { name: "Research Fortified hideout" }).click();
    await page.waitForTimeout(400);
    await shot(page, `stage11-${theme}-research`);
  });
}
