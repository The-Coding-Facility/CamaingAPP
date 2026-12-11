import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const entry = (name: string) => screen.getByRole("listitem", { name });
const open = async (name: string) => {
  const button = within(entry(name)).getByRole("button", { name: `About ${name}` });
  expect(button.getAttribute("aria-expanded")).toBe("false");
  await act(async () => fireEvent.click(button));
  expect(button.getAttribute("aria-expanded")).toBe("true");
  return within(entry(name)).getByRole("region", { name: `About ${name}` });
};

describe("research icons and info", () => {
  it("marks every entry with the kind of thing it unlocks", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Research");
    await screen.findByRole("listitem", { name: "Farm" });
    expect(entry("Farm").querySelector('[data-kind="building"]')).toBeTruthy();
    expect(entry("Orchard").querySelector('[data-kind="extension"]')).toBeTruthy();
    expect(entry("Castle").querySelector('[data-kind="capital"]')).toBeTruthy();
    expect(entry("Trade agreement").querySelector('[data-kind="treaty"]')).toBeTruthy();
  });

  it("opens and closes a short description with the data and its purpose", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Research");
    await screen.findByRole("listitem", { name: "Farm" });
    const info = await open("Farm");
    expect(within(info).getByText("Building")).toBeTruthy();
    expect(within(info).getByText(/Your first steady food source/)).toBeTruthy();
    expect(within(info).getByText(/500 Gold/)).toBeTruthy();
    expect(within(info).getByText("+60 food per harvest")).toBeTruthy();
    expect(within(info).getByText(/4 workers/)).toBeTruthy();
    await act(async () => fireEvent.click(within(entry("Farm")).getByRole("button", { name: "About Farm" })));
    expect(within(entry("Farm")).queryByRole("region", { name: "About Farm" })).toBeNull();
  });

  it("uses the treaty's and the ability's own text", async () => {
    renderCampaign(realmState((s) => s.players.p1!.research.done.push("f3_w")));
    await openCampaignTab("Research");
    await screen.findByRole("listitem", { name: "Farm" });
    expect(within(await open("Trade agreement")).getByText(/deliveries arrive after one round/)).toBeTruthy();
    const march = await open("Forced March");
    expect(within(march).getByText("Ability")).toBeTruthy();
    expect(within(march).getByText(/moves one extra field once per round/)).toBeTruthy();
  });

  it("leaves out the purpose line for an entry without one", async () => {
    const node = crownsMode().research.foundational_1!.groups.agriculture!.nodes.f1_c!;
    const text = node.text;
    delete node.text;
    try {
      renderCampaign(realmState());
      await openCampaignTab("Research");
      await screen.findByRole("listitem", { name: "Orchard" });
      const info = await open("Orchard");
      expect(within(info).getByText("Extension")).toBeTruthy();
      expect(info.querySelector("[data-purpose]")).toBeNull();
    } finally {
      node.text = text;
    }
  });

  it("speaks German", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Research");
    await screen.findByRole("listitem", { name: "Farm" });
    await act(async () => useSettings.setState({ language: "de" }));
    await screen.findByRole("listitem", { name: "Hof" });
    await act(async () => fireEvent.click(within(screen.getByRole("listitem", { name: "Hof" })).getByRole("button", { name: "Info zu Hof" })));
    const info = within(screen.getByRole("listitem", { name: "Hof" })).getByRole("region", { name: "Info zu Hof" });
    expect(within(info).getByText("Gebäude")).toBeTruthy();
    expect(within(info).getByText(/Deine erste feste Nahrungsquelle/)).toBeTruthy();
  });
});
