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

export async function expectAp(page: Page, ap: number, max = 6) {
  await expect(page.getByRole("img", { name: `${ap} of ${max} action points` })).toBeVisible();
}
