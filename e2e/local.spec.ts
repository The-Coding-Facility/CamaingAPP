import { expect, test } from "@playwright/test";
import { expectAp, moveNextToCapital, openTab, prepare, recruitAtCapital, shot } from "./helpers.js";

for (const theme of ["scifi", "fantasy"] as const) {
  test(`Test mode campaign on one device (${theme})`, async ({ page }) => {
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await expect(page.getByRole("link", { name: /Start campaign/ })).toBeVisible();
    await page.waitForTimeout(1600);
    await shot(page, `local-${theme}-menu`);

    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Kitchen Table War");
    for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Next" }).click();
    // A fixed map: with a random one the capital may have no neighbour that costs 1 AP.
    await page.getByLabel("Map key").fill("MAP-20000-00GS2-HWYAE-G4M88");
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await shot(page, `local-${theme}-players`);
    await page.getByRole("button", { name: "Create campaign" }).click();

    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    // No start army: Anna recruits her first unit, it stands at the capital next round.
    await page.getByRole("combobox").selectOption({ label: "Anna" });
    await expectAp(page, 3);
    await recruitAtCapital(page, "Spearmen");
    await page.getByRole("combobox").selectOption({ label: "Host" });
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page.getByText(/Round 2 ·/).first()).toBeVisible();

    await page.getByRole("combobox").selectOption({ label: "Anna" });
    await openTab(page, "Atlas");
    await expectAp(page, 6);
    await moveNextToCapital(page);
    await expectAp(page, 5);
    await shot(page, `local-${theme}-atlas`);

    await page.getByRole("combobox").selectOption({ label: "Host" });
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page.getByText(/Round 3 ·/).first()).toBeVisible();
    await page.getByRole("tab", { name: "Overview" }).click();
    await page.waitForTimeout(900);
    await shot(page, `local-${theme}-overview`);
  });
}
