import { expect, test } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** 0.9.0 on a phone: Close Borders waits a round, a lumber camp under construction shows its hammer on the Atlas and as a card. */
for (const theme of ["scifi", "fantasy"] as const) {
  test(`building cards, construction hammer and Close Borders (${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Closed Gates");
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    const viewAs = (name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

    // Round 1: Anna researches the lumber camp and closes her borders.
    await viewAs("Anna");
    await openTab(page, "Research");
    await page.getByRole("button", { name: "Research Lumber camp" }).click();
    await openTab(page, "Edicts");
    await page.getByRole("button", { name: "Decrees" }).click();
    const borders = page.getByRole("listitem", { name: "Close Borders" });
    await expect(borders.getByText("One-time cost: 1 AP · 1 Prestige")).toBeVisible();
    await borders.getByRole("button", { name: "Proclaim Close Borders" }).click();
    await expect(borders.getByText("Takes effect in round 2")).toBeVisible();
    await expect(borders.getByRole("button", { name: "Cancel Close Borders" })).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, `stage9-${theme}-decree`);

    await viewAs("Host");
    await page.getByRole("button", { name: "Next round" }).click();
    await expect(page.getByText(/Round 2 ·/).first()).toBeVisible();

    // Round 2: the decree holds; Anna builds a lumber camp on her capital field.
    await viewAs("Anna");
    await openTab(page, "Edicts");
    await page.getByRole("button", { name: "Decrees" }).click();
    await expect(page.getByRole("listitem", { name: "Close Borders" }).getByText("Active", { exact: true })).toBeVisible();
    await openTab(page, "Atlas");
    const capital = page.locator('[role="button"][aria-label^="Field "][aria-label$=" · Yours"]').first();
    const label = (await capital.getAttribute("aria-label"))!;
    await capital.click();
    const sheet = page.getByRole("region", { name: label.split(" · ")[0]! });
    await sheet.getByRole("button", { name: "Build here" }).click();
    await page.getByRole("button", { name: "Build Lumber camp" }).click();
    // The build panel closes by itself once the order is placed.
    await expect(page.getByRole("button", { name: "Build Lumber camp" })).toBeHidden();

    // The hammer on the map, and a card that says so.
    await expect(capital.locator('[data-testid="construction"]')).toHaveText("1");
    await capital.click();
    const cards = sheet.getByRole("list", { name: "Buildings" });
    const lumber = cards.getByRole("button", { name: /^Lumber camp, ready next round/ });
    await expect(lumber).toHaveAttribute("data-state", "building");
    await page.waitForTimeout(500);
    await shot(page, `stage9-${theme}-cards`);

    // Turning the capital card shows its back; turning the lumber camp turns the capital back.
    const cap = cards.getByRole("button").first();
    await cap.click();
    await expect(cap).toHaveAttribute("aria-pressed", "true");
    await page.waitForTimeout(700);
    await shot(page, `stage9-${theme}-turned`);
    await lumber.click();
    await expect(cap).toHaveAttribute("aria-pressed", "false");
    await expect(lumber).toHaveAttribute("aria-pressed", "true");
    await expect(lumber.getByText("Free slot", { exact: false })).toBeVisible();
    await page.waitForTimeout(700);
    await shot(page, `stage9-${theme}-extensions`);
  });
}
