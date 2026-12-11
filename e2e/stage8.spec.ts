import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

/** 0.8.0 on a phone: border control explained and claimed, research info, the Atlas group in Fantasy. */
const CLAIMABLE = /^(Plains|Forest|Jungle|Swamp|Desert|Mountains|Ruins)$/;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;

/** A claimable, unowned field next to the viewer's land: its hex label. */
async function borderField(page: Page): Promise<string> {
  const labels = (await page.locator('[role="button"][aria-label^="Field "]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""))).filter(Boolean);
  const byCoord = new Map(labels.map((l) => [/^Field (-?\d+,-?\d+)/.exec(l)![1]!, l]));
  for (const own of labels.filter((l) => / · Yours$/.test(l))) {
    const [q, r] = /^Field (-?\d+),(-?\d+)/.exec(own)!.slice(1).map(Number) as [number, number];
    for (const [dq, dr] of DIRS) {
      const l = byCoord.get(`${q + dq},${r + dr}`);
      const parts = l?.split(" · ") ?? [];
      if (l && parts.length === 2 && CLAIMABLE.test(parts[1]!)) return l;
    }
  }
  throw new Error("no border field");
}

for (const theme of ["scifi", "fantasy"] as const) {
  test(`border control, research info and the map group (${theme})`, async ({ page }) => {
    await prepare(page, theme);
    await page.goto("http://127.0.0.1:4173/");
    await page.getByRole("button", { name: /Test mode/ }).click();
    await page.getByRole("link", { name: /Start campaign/ }).click();
    await page.getByLabel("Campaign name").fill("Border Lands");
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Name 1").fill("Anna");
    await page.getByLabel("Name 2").fill("Brand");
    await page.getByRole("button", { name: "Create campaign" }).click();
    await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
    const viewAs = (name: string) => page.getByRole("combobox", { name: "View as" }).selectOption({ label: name });

    // The map group: "Atlas" in Fantasy, "Map" in Sci-Fi.
    const sections = page.getByRole("tablist", { name: "Sections" });
    await expect(sections.getByRole("tab", { name: theme === "fantasy" ? "Atlas" : "Map", exact: true })).toBeVisible();

    // Anna looks at a field next to her capital: no troops, but border control grows.
    await viewAs("Anna");
    await openTab(page, "Atlas");
    const field = await borderField(page);
    await page.getByRole("button", { name: field, exact: true }).click();
    const sheet = page.getByRole("region", { name: field.split(" · ")[0]! });
    await expect(sheet.getByText("You control 0 % of this field.")).toBeVisible();
    await expect(sheet.getByText("+25 % per round (borders your land)")).toBeVisible();
    await expect(sheet.getByText("Claimable in 4 rounds.")).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `stage8-${theme}-control`);

    // Four rounds later she claims it.
    await viewAs("Host");
    for (let round = 2; round <= 5; round++) {
      await page.getByRole("button", { name: "Next round" }).click();
      await expect(page.getByText(new RegExp(`Round ${round} ·`)).first()).toBeVisible();
    }
    await viewAs("Anna");
    await openTab(page, "Atlas");
    await page.getByRole("button", { name: field, exact: true }).click();
    await expect(sheet.getByText("You control 100 % of this field.")).toBeVisible();
    await sheet.getByRole("button", { name: /^Claim/ }).click();
    await expect(page.getByRole("button", { name: `${field} · Yours`, exact: true })).toBeVisible();

    // Research: icons and an "i" that explains an entry.
    await openTab(page, "Research");
    const farm = page.getByRole("listitem", { name: "Farm" });
    await farm.getByRole("button", { name: "About Farm" }).click();
    await expect(farm.getByRole("region", { name: "About Farm" }).getByText(/Your first steady food source/)).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `stage8-${theme}-research`);
  });
}
