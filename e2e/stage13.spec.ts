import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();
const viewAs = (page: Page, name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

/** 0.13.0 on a phone: Burning Worlds 0.2.0 with two ready factions of different types. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`Burning Worlds 0.2.0: faction types, taxes and type research (${theme})`, async ({ page }) => {
    test.setTimeout(150_000);
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Wardens and Kin");
    await page.getByRole("radio", { name: /^Burning Worlds/ }).check();
    for (let i = 0; i < 10 && !(await page.getByLabel("Name 1").isVisible()); i++) await next(page);
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    const factions = page.getByLabel("Faction");
    await factions.nth(0).selectOption({ label: "Spire Wardens" });
    await factions.nth(1).selectOption({ label: "Foundry Kin" });
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    await viewAs(page, "Anna");

    // Your faction: type, special resource, the tax ability.
    await openTab(page, "Overview");
    const card = page.getByRole("region", { name: "Your faction" });
    await expect(card.getByRole("heading", { name: "Spire Wardens" })).toBeVisible();
    await expect(card.getByText(/^Levy: \+10 Credits per own territory/)).toBeVisible();
    await expect(card.getByText("Writs: 0")).toBeVisible();
    await card.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `stage13-${theme}-your-faction`);

    // The wardens' own research, paid with Writs; Foundry Kin research is not shown to them.
    await openTab(page, "Research");
    await expect(page.getByRole("heading", { name: "Spire Wardens", level: 4 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Foundry Kin", level: 4 })).toHaveCount(0);
    const toll = page.getByRole("listitem", { name: "Toll gates" });
    await expect(toll.getByText("10 Writs")).toBeVisible();
    await toll.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `stage13-${theme}-type-research`);

    // After a round: taxes among the Credits income.
    await viewAs(page, "Host");
    await page.getByRole("button", { name: "Next round", exact: true }).click();
    await viewAs(page, "Anna");
    await openTab(page, "Economy");
    await page.getByRole("button", { name: /Credits/ }).first().click();
    await expect(page.getByText(/Taxes/).first()).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, `stage13-${theme}-taxes`);
  });
}
