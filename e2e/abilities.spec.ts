import { expect, test } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** 0.6.0 on a phone: the grouped menu, the research path, start missions and the parchment map. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`menu groups, research path and start missions (${theme})`, async ({ page }) => {
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Paths of Ash");
    await page.getByRole("button", { name: "Next" }).click();
    // Rules: start missions on, each player picks from three.
    await page.getByRole("switch", { name: "Start missions" }).click();
    await expect(page.getByRole("group", { name: "Missions on offer" })).toBeVisible();
    await shot(page, `abilities-${theme}-wizard-missions`);
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();

    // The host sees who is still choosing (Court → Quests).
    await openTab(page, "Quests");
    const overview = page.getByRole("region", { name: "Start missions" });
    await expect(overview.getByText(/Anna: still choosing/)).toBeVisible();

    // Anna picks her start mission; the choice asks first and then disappears.
    await page.getByRole("combobox", { name: "View as" }).selectOption({ label: "Anna" });
    await openTab(page, "Overview");
    const offer = page.getByRole("region", { name: "Choose your start mission" });
    const cards = offer.getByRole("article");
    await expect(cards).toHaveCount(3);
    const mission = (await cards.first().getAttribute("aria-label"))!;
    await cards.first().getByRole("button", { name: `Choose ${mission}` }).click();
    const confirm = page.getByRole("dialog", { name: "Choose your start mission" });
    await expect(confirm.getByText(/cannot change it later/)).toBeVisible();
    await confirm.getByRole("button", { name: "Choose", exact: true }).click();
    await expect(offer).toBeHidden();
    await openTab(page, "Quests");
    await expect(page.getByText(mission).first()).toBeVisible();
    await expect(page.getByText("Start mission", { exact: true }).first()).toBeVisible();

    // Five groups plus the campaign gear; the realm group has its own row.
    const sections = page.getByRole("tablist", { name: "Sections" });
    await expect(sections.getByRole("tab")).toHaveCount(6);
    await sections.getByRole("tab", { name: "Realm", exact: true }).click();
    const realm = page.getByRole("tablist", { name: "Realm", exact: true });
    await expect(realm.getByRole("tab")).toHaveText(["Economy", "Research", "Abilities", "Market", "Edicts"]);
    await page.waitForTimeout(900);
    await shot(page, `abilities-${theme}-menu`);

    // Research: the three paths are one decision, out of reach until the capital is a Great Castle.
    await openTab(page, "Research");
    const path = page.getByRole("region", { name: "Choose your path" });
    await expect(path.getByRole("article")).toHaveCount(3);
    await expect(path.getByText(/Great Castle/)).toBeVisible();
    await expect(path.getByRole("button", { name: /^Choose / })).toHaveCount(0);
    await expect(page.getByText("400").first()).toBeVisible();
    await page.waitForTimeout(900);
    await shot(page, `abilities-${theme}-research`);

    // No abilities yet: the tab points to research.
    await openTab(page, "Abilities");
    await expect(page.getByRole("button", { name: "Open research" })).toBeVisible();

    // The atlas: old parchment in Fantasy, clean in Sci-Fi.
    await openTab(page, "Atlas");
    await expect(page.getByRole("group", { name: "Atlas" })).toBeVisible();
    if (theme === "fantasy") {
      await expect(page.getByTestId("parchment")).toBeVisible();
      await expect(page.getByTestId("compass")).toBeAttached();
    } else await expect(page.getByTestId("parchment")).toHaveCount(0);
    await page.waitForTimeout(600);
    await shot(page, `abilities-${theme}-atlas`);
  });
}
