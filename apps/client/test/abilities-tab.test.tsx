import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
const learn = (...nodes: string[]) => (s: GameState) => {
  s.players.p1!.research.done.push(...nodes);
  s.players.p1!.resources.prestige = 100;
  s.players.p1!.resources.research_points = 500;
};
/** Gives Anna an army (a character and a unit) at her capital. */
const withArmy = (s: GameState) => {
  const capital = Object.values(s.fields).find((f) => f.ownerId === "p1")!;
  const soldier = (id: string, kind: "character" | "unit") => ({ id, kind, name: id === "c1" ? "Lord Ash" : "Pikes", typeId: "infantry", models: kind === "unit" ? 10 : 1, points: 100, equipment: [], skills: [], wounds: [] });
  s.forces.army = { id: "army", ownerId: "p1", name: "Iron Host", fieldId: capital.id, soldiers: [soldier("c1", "character"), soldier("u1", "unit")], plannedPath: [], movesThisRound: 0, supply: {} };
  s.forces.scouts = { id: "scouts", ownerId: "p1", name: "Scouts", fieldId: capital.id, soldiers: [soldier("u2", "unit")], plannedPath: [], movesThisRound: 0, supply: {} };
};

describe("abilities tab", () => {
  it("explains where abilities come from when there are none", async () => {
    renderCampaign(realmState());
    await openCampaignTab("Abilities");
    expect(await screen.findByText(/Research unlocks abilities/)).toBeTruthy();
    await click(screen.getByRole("button", { name: "Open research" }));
    expect(screen.getByRole("tab", { name: "Research", selected: true })).toBeTruthy();
  });

  it("lists passive abilities as always active", async () => {
    renderCampaign(realmState(learn("war_2_c")));
    await openCampaignTab("Abilities");
    const card = await screen.findByRole("article", { name: "Iron Supply" });
    expect(within(card).getByText("Always active")).toBeTruthy();
    expect(within(card).queryByRole("button")).toBeNull();
  });

  it("sends Forced March for a chosen army (armies only)", async () => {
    const { sendCommand } = renderCampaign(realmState((s) => { learn("war_2_b")(s); withArmy(s); }));
    await openCampaignTab("Abilities");
    const card = await screen.findByRole("article", { name: "Forced March" });
    expect(within(card).getByText(/15 Prestige/)).toBeTruthy();
    await click(within(card).getByRole("button", { name: "Use Forced March" }));
    const sheet = await screen.findByRole("dialog", { name: "Forced March" });
    expect(within(sheet).queryByRole("button", { name: "Scouts" })).toBeNull();
    await click(within(sheet).getByRole("button", { name: "Iron Host" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "useAbility", abilityId: "forced_march", forceId: "army" }, 1, undefined);
  });

  it("sends Spread Rumors against a chosen realm", async () => {
    const { sendCommand } = renderCampaign(realmState(learn("union_2_b")));
    await openCampaignTab("Abilities");
    await click(within(await screen.findByRole("article", { name: "Spread Rumors" })).getByRole("button", { name: "Use Spread Rumors" }));
    const sheet = await screen.findByRole("dialog", { name: "Spread Rumors" });
    await click(within(sheet).getByRole("button", { name: "Brand" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "useAbility", abilityId: "spread_rumors", targetId: "p2" }, 1, undefined);
  });

  it("shows when a used ability is ready again and what is in force", async () => {
    renderCampaign(realmState((s) => {
      learn("union_2_b")(s);
      s.players.p1!.abilityCooldowns.spread_rumors = s.round + 4;
      s.bans.push({ kind: "rumor", by: "p1", target: "p2", untilRound: s.round + 1 });
    }));
    await openCampaignTab("Abilities");
    const card = await screen.findByRole("article", { name: "Spread Rumors" });
    expect(within(card).getByText("Ready in round 5")).toBeTruthy();
    expect(within(card).queryByRole("button", { name: "Use Spread Rumors" })).toBeNull();
    expect(screen.getByText("Brand is off the world market until round 2.")).toBeTruthy();
  });
});

describe("market with abilities", () => {
  it("offers research points for iron with Iron Supply", async () => {
    const { sendCommand } = renderCampaign(realmState(learn("war_2_c")));
    await openCampaignTab("Market");
    await click(await screen.findByRole("button", { name: /^Iron(?! ore)(?!ware)/ }));
    const pay = screen.getByRole("button", { name: /^Buy 1 for \d+ research points$/ });
    await click(pay);
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "trade", resourceId: "iron", amount: 1, side: "buy", pay: "research_points" }, 1, undefined);
  });

  it("offers prestige for research points with Knowledge is Power", async () => {
    const { sendCommand } = renderCampaign(realmState(learn("union_2_c")));
    await openCampaignTab("Market");
    await click(await screen.findByRole("button", { name: /^Prestige/ }));
    await click(screen.getByRole("button", { name: "Buy 1 for 10 research points" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "trade", resourceId: "prestige", amount: 1, side: "buy", pay: "research_points" }, 1, undefined);
  });

  it("closes the market while rumors bar the realm", async () => {
    renderCampaign(realmState((s) => s.bans.push({ kind: "rumor", by: "p2", target: "p1", untilRound: 2 })));
    await openCampaignTab("Market");
    expect(await screen.findByText("Rumors keep you off the world market until round 2.")).toBeTruthy();
    expect((screen.getByRole("button", { name: /^Wood/ }) as HTMLButtonElement).disabled).toBe(true);
  });
});

void crownsMode;
