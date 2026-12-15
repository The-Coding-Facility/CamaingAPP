/// <reference lib="dom" />
import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, recruitAtCapital, shot } from "./helpers.js";

async function newLocalCampaign(page: Page) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: /Test mode/ }).click();
  await page.getByRole("link", { name: /Start campaign/ }).click();
  await page.getByLabel("Campaign name").fill("Field of Crows");
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Anna");
  await page.getByLabel("Name 2").fill("Brand");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
}

const seat = (page: Page, label: string) => page.getByRole("combobox").first().selectOption({ label });
const openBattles = async (page: Page) => {
  await page.getByRole("button", { name: /^Battles/ }).click();
  return page.getByRole("dialog", { name: "Battles" });
};

/** Test helper: moves Brand's first force next to Anna's Pikes onto a field Brand owns (edits Test-mode storage). */
async function faceOff(page: Page): Promise<string> {
  const id = await page.evaluate(async () => {
    type Field = { id: string; q: number; r: number; ownerId: string | null; terrain: string; baseTerrain: string };
    type Force = { ownerId: string; name: string; fieldId: string };
    type Rec = { state: { players: Record<string, unknown>; forces: Record<string, Force>; fields: Record<string, Field> } };
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open("warforge-local", 1);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const tx = db.transaction("campaigns", "readwrite");
    const store = tx.objectStore("campaigns");
    const all = await new Promise<Rec[]>((res) => {
      const r = store.getAll();
      r.onsuccess = () => res(r.result);
    });
    const rec = all[0]!;
    const s = rec.state;
    const [a, b] = Object.keys(s.players);
    const af = Object.values(s.forces).find((f) => f.ownerId === a && f.name === "Pikes")!;
    const at = s.fields[af.fieldId];
    const dist = (x: Field, y: Field) => (Math.abs(x.q - y.q) + Math.abs(x.r - y.r) + Math.abs(x.q + x.r - y.q - y.r)) / 2;
    const target = Object.values(s.fields).find((f) => !f.ownerId && dist(f, at!) === 1)!;
    target.ownerId = b!;
    target.terrain = "plains";
    target.baseTerrain = "plains";
    Object.values(s.forces).find((f) => f.ownerId === b)!.fieldId = target.id;
    store.put(rec);
    await new Promise((res) => (tx.oncomplete = res));
    db.close();
    return `${target.q},${target.r}`;
  });
  await page.reload();
  await expect(page.getByRole("button", { name: /Next round|Finish round/ })).toBeVisible();
  return id;
}

for (const theme of ["scifi", "fantasy"] as const) {
  for (const device of ["phone", "desktop"] as const) {
    test(`recruit, attack and fight a battle in Test mode (${theme}, ${device})`, async ({ page }) => {
      test.setTimeout(120_000);
      if (device === "desktop") await page.setViewportSize({ width: 1280, height: 860 });
      await prepare(page, theme, { reduceMotion: true });
      await newLocalCampaign(page);
      const tag = `military-${theme}-${device}`;

      // Nobody starts with an army: both realms recruit their first unit at the capital.
      await seat(page, "Anna");
      await openTab(page, "Armies");
      await expect(page.getByText(/no forces yet/)).toBeVisible();
      await openTab(page, "Armies");
      await page.getByRole("button", { name: "Recruit", exact: true }).click();
      const form = page.getByRole("dialog", { name: "Recruit" });
      await form.getByLabel("Name", { exact: true }).fill("Pikes");
      await form.getByLabel("Gold price (points)").fill("90");
      await form.getByRole("button", { name: "Add equipment" }).click();
      await form.getByLabel("Equipment name").fill("Long pikes");
      await form.getByRole("button", { name: "Add", exact: true }).click();
      await shot(page, `${tag}-recruit`);
      await form.getByRole("button", { name: "Recruit for 90 gold" }).click();
      await page.getByRole("tab", { name: "Orders" }).click();
      await expect(page.getByText("Pikes", { exact: true })).toBeVisible();
      await seat(page, "Brand");
      await recruitAtCapital(page, "Spearmen");

      await seat(page, "Host");
      await page.getByRole("button", { name: "Next round" }).click();
      await expect(page.getByText(/Round 2 ·/).first()).toBeVisible();
      await seat(page, "Anna");
      await openTab(page, "Armies");
      await expect(page.getByRole("heading", { name: /Pikes/ })).toBeVisible();
      await shot(page, `${tag}-armies`);

      // Attack Brand's field next door.
      const target = await faceOff(page);
      await seat(page, "Anna");
      await openTab(page, "Atlas");
      await page.getByRole("button", { name: new RegExp(`^Field ${target} ·`) }).click();
      await page.getByRole("button", { name: /^Attack/ }).click();
      await seat(page, "Host");
      await page.getByRole("button", { name: "Next round" }).click();
      await expect(page.getByRole("button", { name: /^Battles · 1 open/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "Finish round" })).toBeDisabled();

      // Both report, Brand rolls for his lost unit, Anna takes the field.
      await seat(page, "Anna");
      let win = await openBattles(page);
      await shot(page, `${tag}-battle`);
      await win.getByRole("radio", { name: "Anna" }).click();
      await win.getByRole("button", { name: "Send report" }).click();
      await win.getByRole("button", { name: "Minimize" }).click();
      await seat(page, "Brand");
      win = await openBattles(page);
      await win.getByRole("radio", { name: "Anna" }).click();
      await win.getByLabel("Outcome for Spearmen").selectOption("destroyed");
      await win.getByRole("button", { name: "Send report" }).click();
      await win.getByRole("button", { name: /^Roll D6 for Spearmen/ }).click();
      await win.getByRole("button", { name: "Minimize" }).click();
      await seat(page, "Anna");
      win = await openBattles(page);
      await win.getByRole("button", { name: "Take over" }).click();
      await expect(win.getByText("resolved")).toBeVisible();
      await shot(page, `${tag}-resolved`);
      await win.getByRole("button", { name: "Minimize" }).click();

      await seat(page, "Host");
      await page.getByRole("button", { name: "Finish round" }).click();
      await expect(page.getByText(/Round 3 ·/).first()).toBeVisible();
    });
  }
}
