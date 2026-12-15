import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

const LIST = ["Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords", "-, Sword, -, -, S, -, 1, 10, Melee", "Ash Kings, Chain axe, -, -, S+1, -1, 1, 25, Melee", "keywords,", "keywords, Description", "Melee, Can only be used in close combat"].join("\n");
const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();
const viewAs = (page: Page, name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

/** 0.12.0 on a phone: a Test-mode Burning Worlds campaign on a Burned map with created factions, neutrals and a price list. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`Burning Worlds 0.1.1: Burned map, own factions, neutrals and a price list (${theme})`, async ({ page }) => {
    test.setTimeout(180_000);
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Dust and Glass");
    await page.getByRole("radio", { name: /^Burning Worlds/ }).check();
    // The first question of Burning Worlds: Standard or Burned.
    await page.getByRole("radiogroup", { name: "Map" }).getByRole("radio", { name: /Burned/ }).check();
    for (let i = 0; i < 4; i++) await next(page);

    // Map: the desert share instead of the terrain mix, and neutral armies with their chance.
    await expect(page.getByLabel("Desert share (%)")).toBeVisible();
    await expect(page.getByText("Terrain mix")).toHaveCount(0);
    await page.getByRole("switch", { name: /^Neutral armies and bases/ }).click();
    await page.getByLabel("Chance per round (%)").fill("100");
    await page.waitForTimeout(300);
    await shot(page, `stage12-${theme}-map-step`);
    await next(page);

    // Faction configuration → creator: two own factions of the placeholder type.
    await expect(page.getByRole("heading", { name: "Faction configuration" })).toBeVisible();
    await page.getByRole("radio", { name: "New configuration" }).click();
    await next(page);
    await page.getByRole("button", { name: "New faction" }).click();
    await page.getByRole("button", { name: "New faction" }).click();
    await page.getByLabel("Name of faction 1").fill("Ash Kings");
    await page.getByLabel("Name of faction 2").fill("Rust Saints");
    await page.waitForTimeout(300);
    await shot(page, `stage12-${theme}-factions`);
    await next(page);

    // Price list: the standard template, filled in and uploaded; Save configuration is offered.
    await page.getByRole("radio", { name: "Standard" }).click();
    await page.getByLabel("Upload the filled list").setInputFiles({ name: "price-list.txt", mimeType: "text/plain", buffer: Buffer.from(LIST) });
    await expect(page.getByText("2 items · 1 keyword")).toBeVisible();
    await expect(page.getByRole("link", { name: "Save configuration" })).toBeVisible();
    await page.waitForTimeout(300);
    await shot(page, `stage12-${theme}-price-list`);
    await next(page);

    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    await viewAs(page, "Anna");

    // Every territory is desert, dune, city or ruins; the "i" explains the hideout's terrain.
    await openTab(page, "Atlas");
    const own = page.locator('g[role="button"][aria-label^="Territory "][aria-label$=" · Yours"]');
    await expect(own.first()).toBeVisible();
    const label = (await own.first().getAttribute("aria-label"))!.split(" · ")[0]!;
    await own.first().click();
    const sheet = page.getByRole("region", { name: label });
    await sheet.getByRole("button", { name: /^About (Desert|Dune|City|Ruins)$/ }).click();
    await expect(sheet.getByRole("list", { name: /^About / })).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `stage12-${theme}-burned-map`);

    // Anna's faction has its own research; Brand's is not shown to her.
    await openTab(page, "Research");
    await expect(page.getByRole("heading", { name: "Ash Kings" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rust Saints" })).toHaveCount(0);
    await page.getByRole("heading", { name: "Ash Kings" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `stage12-${theme}-faction-research`);

    // The price list on the armies page: Anna's faction may buy the chain axe.
    await openTab(page, "Armies");
    const list = page.getByRole("region", { name: "Price list" });
    await expect(list.getByText("Sword")).toBeVisible();
    await expect(list.getByText("Chain axe")).toBeVisible();
    await list.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot(page, `stage12-${theme}-price-card`);

    // Neutrals are listed among the campaign's settings.
    await openTab(page, "Settings");
    await expect(page.getByText("on, 100 % a round")).toBeVisible();
  });
}
