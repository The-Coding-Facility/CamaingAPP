import { expect, test, type Page } from "@playwright/test";
import { openTab, prepare, shot } from "./helpers.js";

async function newLocalCampaign(page: Page) {
  await page.goto("http://127.0.0.1:4173/");
  await page.getByRole("button", { name: /Test mode/ }).click();
  await page.getByRole("link", { name: /Start campaign/ }).click();
  await page.getByLabel("Campaign name").fill("Crown of Thorns");
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name 1").fill("Anna");
  await page.getByLabel("Name 2").fill("Brand");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await expect(page.getByRole("button", { name: "Next round" })).toBeVisible();
}
const seat = (page: Page, label: string) => page.getByRole("combobox").first().selectOption({ label });

for (const theme of ["scifi", "fantasy"] as const) {
  for (const device of ["phone", "desktop"] as const) {
    test(`edicts, diplomacy, messages, quests and victory in Test mode (${theme}, ${device})`, async ({ page }) => {
      test.setTimeout(120_000);
      if (device === "desktop") await page.setViewportSize({ width: 1280, height: 860 });
      await prepare(page, theme, { reduceMotion: true });
      await newLocalCampaign(page);
      const tag = `realm-${theme}-${device}`;

      // Anna: an edict, an offer to Brand and a message.
      await seat(page, "Anna");
      await openTab(page, "Edicts");
      await page.getByRole("button", { name: "Issue Propaganda" }).click();
      await expect(page.getByRole("listitem", { name: "Propaganda" }).getByText("Ready again in round 4")).toBeVisible();
      await shot(page, `${tag}-edicts`);
      await openTab(page, "Diplomacy");
      await page.getByRole("button", { name: "Propose to Brand" }).click();
      await expect(page.getByText(/arrives in round 2/)).toBeVisible();
      await shot(page, `${tag}-diplomacy`);
      await openTab(page, "Messages");
      await page.getByLabel("Message", { exact: true }).fill("Shall we talk about the border?");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.getByRole("article", { name: "From Anna" })).toBeVisible();

      // The host writes a quest for Anna and ends the round.
      await seat(page, "Host");
      await openTab(page, "Quests");
      await page.getByLabel("Name", { exact: true }).fill("The lost relic");
      await page.getByLabel("Objective", { exact: true }).fill("Hold the ruins for two rounds.");
      await page.getByLabel("Reward amount").fill("300");
      await page.getByRole("checkbox", { name: "Anna" }).check();
      await page.getByRole("button", { name: "Save quest" }).click();
      await expect(page.getByRole("article", { name: "The lost relic" })).toBeVisible();
      await shot(page, `${tag}-quest`);
      await page.getByRole("button", { name: "Next round" }).click();
      await expect(page.getByText(/Round 2 ·/).first()).toBeVisible();

      // Brand accepts the pact and reads the message.
      await seat(page, "Brand");
      await openTab(page, "Diplomacy");
      await page.getByRole("listitem", { name: "Offer from Anna" }).getByRole("button", { name: "Accept" }).click();
      await expect(page.getByRole("article", { name: "Anna" }).getByRole("button", { name: "Cancel Non-aggression pact" })).toBeVisible();
      await openTab(page, "Messages");
      await expect(page.getByText("Shall we talk about the border?")).toBeVisible();
      await shot(page, `${tag}-messages`);

      // Anna sees her quest; the host declares her the winner.
      await seat(page, "Anna");
      await openTab(page, "Quests");
      await expect(page.getByRole("article", { name: "The lost relic" })).toBeVisible();
      await seat(page, "Host");
      await openTab(page, "Players");
      await page.getByLabel("Winner").selectOption({ label: "Anna" });
      await page.getByRole("button", { name: "End campaign" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "End campaign" }).click();
      await expect(page.getByText("Anna has won the campaign!")).toBeVisible();
      await shot(page, `${tag}-victory`);
    });
  }
}
