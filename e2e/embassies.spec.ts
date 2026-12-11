import { expect, test } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** 0.7.0 on a phone: negotiations, an embassy in Brand's realm, its flag and its extensions. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`negotiations and an embassy (${theme})`, async ({ page }) => {
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Envoys of Ash");
    await page.getByRole("button", { name: "Next" }).click();
    // Rules: advanced diplomacy, no fog so Anna sees Brand's land.
    await page.getByRole("switch", { name: "Advanced diplomacy" }).click();
    await page.getByRole("switch", { name: "Fog of war" }).click();
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    const viewAs = (name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

    // Anna researches the embassy and offers negotiations to Brand.
    await viewAs("Anna");
    await openTab(page, "Research");
    await page.getByRole("button", { name: "Research Embassy" }).click();
    await openTab(page, "Diplomacy");
    const brand = page.getByRole("article", { name: "Brand" });
    await brand.getByRole("button", { name: "Open negotiations" }).click();
    await expect(brand.getByText("Negotiations offered.")).toBeVisible();

    // A round later Brand accepts.
    await viewAs("Host");
    await page.getByRole("button", { name: "Next round" }).click();
    await viewAs("Brand");
    await openTab(page, "Diplomacy");
    await page.getByRole("listitem", { name: "Offer from Anna" }).getByRole("button", { name: "Accept" }).click();

    // Anna builds her embassy on one of Brand's fields.
    await viewAs("Anna");
    await openTab(page, "Diplomacy");
    await expect(brand.getByText(/Negotiations open since round/)).toBeVisible();
    await brand.getByRole("button", { name: "Build embassy" }).click();
    const sheet = page.getByRole("dialog", { name: "Build an embassy in Brand" });
    await expect(sheet.getByText(/500 Gold/)).toBeVisible();
    await shot(page, `embassies-${theme}-pick`);
    await sheet.getByRole("button", { name: /^Field / }).first().click();
    await expect(brand.getByText(/Under construction, ready in round/)).toBeVisible();

    // Next round it stands: extensions to build, a flag on the atlas.
    await viewAs("Host");
    await page.getByRole("button", { name: "Next round" }).click();
    await viewAs("Anna");
    await openTab(page, "Diplomacy");
    await expect(brand.getByRole("listitem")).toHaveCount(5);
    await page.waitForTimeout(600);
    await shot(page, `embassies-${theme}-embassy`);
    await openTab(page, "Atlas");
    await expect(page.getByTestId("embassy-flag")).toHaveCount(1);
    await page.waitForTimeout(600);
    await shot(page, `embassies-${theme}-atlas`);
  });
}
