import { expect, test, type Page } from "@playwright/test";
import { prepare, shot } from "./helpers.js";

async function newLocalCampaign(page: Page) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: /Test mode/ }).click();
  await page.getByRole("link", { name: /Start campaign/ }).click();
  await page.getByLabel("Campaign name").fill("Ledger of Ash");
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Anna");
  await page.getByLabel("Name 2").fill("Brand");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
}

/** Opens a tab directly or, on phones, through "More". */
async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name });
  if (await tab.isVisible()) return tab.click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "More" }).getByRole("button", { name }).click();
}

const goldOf = async (page: Page) => Number((await page.getByText(/^Your gold: /).textContent())!.replace(/\D/g, ""));

for (const theme of ["scifi", "fantasy"] as const) {
  for (const device of ["phone", "desktop"] as const) {
    test(`economy, market and research in Test mode (${theme}, ${device})`, async ({ page }) => {
      if (device === "desktop") await page.setViewportSize({ width: 1280, height: 860 });
      await prepare(page, theme, { reduceMotion: true });
      await newLocalCampaign(page);
      const asAnna = () => page.getByRole("combobox").selectOption({ label: "Anna" });
      const asHost = () => page.getByRole("combobox").selectOption({ label: "Host" });

      await asAnna();
      await openTab(page, "Economy");
      await expect(page.getByRole("button", { name: /^Food/ })).toBeVisible();
      await page.getByRole("button", { name: /^Food/ }).click();
      await shot(page, `economy-${theme}-${device}-economy`);

      await page.getByRole("button", { name: "Build" }).first().click();
      await expect(page.getByRole("listitem", { name: "Farm" }).getByText(/Research required/)).toBeVisible();
      await shot(page, `economy-${theme}-${device}-build`);
      await page.getByRole("button", { name: "Close" }).click();

      await openTab(page, "Market");
      const before = await goldOf(page);
      await page.getByRole("region", { name: "World market" }).getByRole("button", { name: /^Wood/ }).click();
      await page.getByRole("spinbutton", { name: "Amount" }).fill("10");
      await shot(page, `economy-${theme}-${device}-market`);
      await page.getByRole("button", { name: /^Buy 10 for/ }).click();
      await expect.poll(() => goldOf(page)).toBeLessThan(before);

      await openTab(page, "Research");
      await expect(page.getByRole("button", { name: "Research Housing" })).toBeDisabled();
      for (let round = 1; round <= 3; round++) {
        await asHost();
        await page.getByRole("button", { name: "Next round" }).click();
        await expect(page.getByText(new RegExp(`Round ${round + 1} ·`))).toBeVisible();
      }
      await asAnna();
      await openTab(page, "Research");
      await page.getByRole("button", { name: "Research Housing" }).click();
      await expect(page.getByRole("listitem", { name: "Housing" }).getByText("Completes next round")).toBeVisible();
      await shot(page, `economy-${theme}-${device}-research`);

      await asHost();
      await openTab(page, "Economy");
      await expect(page.getByRole("table", { name: "Realms", exact: true })).toBeVisible();
      await shot(page, `economy-${theme}-${device}-host`);
    });
  }
}
