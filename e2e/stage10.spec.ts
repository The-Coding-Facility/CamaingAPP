import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** Creates a two-player Test-mode campaign; `mode` and `start` pick the radio and the start variant. */
async function createCampaign(page: Page, name: string, mode: RegExp, start?: string) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: /Test mode/ }).click();
  await page.getByRole("link", { name: /Start campaign/ }).click();
  await page.getByLabel("Campaign name").fill(name);
  await page.getByRole("radio", { name: mode }).check();
  await page.getByRole("button", { name: "Next" }).click();
  if (start) await page.getByLabel("Start", { exact: true }).selectOption({ label: start });
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Anna");
  await page.getByLabel("Name 2").fill("Brand");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
}

const viewAs = (page: Page, name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });
async function nextRound(page: Page, round: number) {
  await viewAs(page, "Host");
  await page.getByRole("button", { name: "Next round", exact: true }).click();
  await expect(page.getByText(new RegExp(`Round ${round} ·`)).first()).toBeVisible();
}

/** 0.10.0 on a phone: a Starfall galaxy — star map, a spaceport, an operation and food ships. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`Starfall: star map, spaceport, operation and food ships (${theme})`, async ({ page }) => {
    test.setTimeout(180_000);
    await prepare(page, theme);
    await createCampaign(page, "Long Night", /^Starfall/);
    await viewAs(page, "Anna");
    await openTab(page, "Atlas");

    // A galaxy: route lines and round planets, named by their names.
    await expect(page.locator('[data-testid="route"]').first()).toBeAttached();
    expect(await page.locator('[data-testid="planet"]').count()).toBeGreaterThan(8);
    expect(await page.locator('[role="button"][aria-label^="Planet "] polygon').count()).toBe(0);
    // 0.10.1: small 3D planets, and nothing about roads.
    await expect(page.locator('[data-testid="planet"] circle[fill="url(#wf-planet-shade)"]').first()).toBeAttached();
    const home = page.locator('[role="button"][aria-label^="Planet "][aria-label$=" · Yours"]').first();
    const label = (await home.getAttribute("aria-label"))!;
    expect(label).toMatch(/^Planet [A-Z]-\d+ · /);
    await page.waitForTimeout(400);
    await shot(page, `stage10-${theme}-starmap`);

    // Build a spaceport and start an operation on the capital world.
    await home.click();
    const sheet = page.getByRole("region", { name: label.split(" · ")[0]! });
    await sheet.getByRole("button", { name: "Build here" }).click();
    await page.getByRole("button", { name: "Build Spaceport" }).click();
    await expect(page.getByRole("button", { name: "Build Spaceport" })).toBeHidden();
    await home.click();
    await expect(sheet.getByText(/road/i)).toHaveCount(0);
    const ops = sheet.getByRole("region", { name: "Operations" });
    await ops.getByRole("button", { name: "Operations (8)" }).click();
    await ops.getByRole("group", { name: "Propaganda broadcast" }).getByRole("button", { name: "Start" }).click();
    await expect(ops.getByText("Propaganda broadcast — done at the end of this round")).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `stage10-${theme}-operations`);

    // The spaceport takes two rounds; then food ships can be built there.
    await nextRound(page, 2);
    await nextRound(page, 3);
    await viewAs(page, "Anna");
    await openTab(page, "Atlas");
    await home.click();
    const ships = sheet.getByRole("region", { name: "Food ships" });
    await expect(ships.getByText("Each ship carries 50 food.")).toBeVisible();
    await ships.getByLabel("Ships").fill("2");
    await ships.getByRole("button", { name: "Build ships" }).click();
    await page.waitForTimeout(400);
    await shot(page, `stage10-${theme}-shipyard`);

    // They launch at the end of the round and show on the star map and the armies page.
    await nextRound(page, 4);
    await viewAs(page, "Anna");
    await openTab(page, "Atlas");
    await expect(page.locator('[data-testid="force-convoy"] [data-glyph="chest"]')).toBeAttached();
    await openTab(page, "Armies");
    await expect(page.getByRole("region", { name: "Food ships" }).getByText("2 food ships · 100 food on board", { exact: true })).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `stage10-${theme}-ships`);
  });
}

/** 0.10.0: a Crowns and Blades campaign with the wagon start founds its capital where the wagon stands. */
test("wagon start: the wagon founds the capital", async ({ page }) => {
  test.setTimeout(120_000);
  await prepare(page, "fantasy");
  await createCampaign(page, "Long Road", /^Crowns and Blades/, "Wagon (+50 % Gold)");
  await viewAs(page, "Anna");
  await openTab(page, "Armies");
  const card = page.getByRole("region", { name: "Wagon" });
  const where = (await card.getByText(/^Field -?\d+,-?\d+/).textContent())!.split(" · ")[0]!;
  await openTab(page, "Atlas");
  await expect(page.locator('[data-testid="force-wagon"] [data-glyph="cart"]')).toBeAttached();
  await page.locator(`[role="button"][aria-label^="${where} · "]`).click();
  const sheet = page.getByRole("region", { name: where });
  await expect(sheet.getByText("Founds itself in 2 rounds")).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "stage10-wagon");
  await sheet.getByRole("button", { name: "Found the capital here" }).click();
  await expect(page.locator(`[role="button"][aria-label^="${where} · "]`)).toHaveAttribute("aria-label", / · Yours$/);
  await expect(sheet.getByText(/· Capital$/).first()).toBeVisible();
});
