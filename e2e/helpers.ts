import { expect, type Page } from "@playwright/test";

export const shot = (page: Page, name: string) => page.screenshot({ path: `e2e/screenshots/${name}.png` });

/** Sets theme/language before the app loads (fresh browser context). */
export async function prepare(page: Page, theme: "fantasy" | "scifi", extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    ([t, x]) => {
      if (!localStorage.getItem("warforge.settings")) localStorage.setItem("warforge.settings", JSON.stringify({ state: { theme: t, language: "en", ...x }, version: 0 }));
    },
    [theme, extra] as const,
  );
}

/** Opens a campaign tab directly or, on phones, through "More". */
export async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name, exact: true });
  if (await tab.isVisible()) return tab.click();
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("dialog", { name: "More" }).getByRole("button", { name }).click();
}

/** Recruits a unit at the capital from the Armies tab: realms start without an army. */
export async function recruitAtCapital(page: Page, name: string, points = 80) {
  await openTab(page, "Armies");
  await page.getByRole("button", { name: "Recruit", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Recruit" });
  await form.getByLabel("Name", { exact: true }).fill(name);
  await form.getByLabel("Gold price (points)").fill(String(points));
  await form.getByRole("button", { name: `Recruit for ${points} gold` }).click();
  await expect(form).toBeHidden();
}

/** Taps fields next to the player's capital until one offers "Move here (1 AP)", then plans that move. */
export async function moveNextToCapital(page: Page) {
  const own = page.locator('g[role="button"][aria-label*="· Yours"]').first();
  const label = (await own.getAttribute("aria-label"))!;
  const [q, r] = label.match(/Field (-?\d+),(-?\d+)/)!.slice(1).map(Number) as [number, number];
  for (const [dq, dr] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) {
    const hex = page.locator(`g[role="button"][aria-label^="Field ${q + dq!},${r + dr!} "]`);
    if ((await hex.count()) === 0) continue;
    await hex.dispatchEvent("click");
    const move = page.getByRole("button", { name: "Move here (1 AP)" });
    if (await move.isVisible().catch(() => false)) {
      await move.click();
      return;
    }
  }
  throw new Error("No neighbour of the capital costs 1 AP");
}

/** The open sheet fits the screen and scrolls: its title and its last entry can both be reached. */
export async function expectSheetOnScreen(page: Page) {
  const sheet = page.locator(".wf-sheet").last();
  await expect(sheet).toBeVisible();
  const box = (await sheet.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  // A bottom sheet sits on the screen's bottom edge, not inside (and cut off by) the page behind it.
  expect(Math.abs(box.y + box.height - vp.height)).toBeLessThanOrEqual(2);
  await sheet.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(sheet.getByRole("listitem").last()).toBeInViewport();
  await sheet.evaluate((el) => el.scrollTo(0, 0));
  await expect(sheet.getByRole("heading").first()).toBeInViewport();
}

export async function expectAp(page: Page, ap: number, max = 6) {
  await expect(page.getByRole("img", { name: `${ap} of ${max} action points` })).toBeVisible();
}
