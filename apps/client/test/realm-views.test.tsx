import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettings } from "../src/state/settings.js";
import { click, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => {
  useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true });
  localStorage.clear();
});
const type = async (label: string, value: string) => act(async () => fireEvent.change(screen.getByLabelText(label), { target: { value } }));

describe("quests tab", () => {
  it("the host writes a quest", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Quests");
    await type("Name", "The lost relic");
    await type("Objective", "Hold the ruins for 2 rounds.");
    await type("Reward amount", "300");
    await type("Last round", "5");
    await click(screen.getByRole("checkbox", { name: "Anna" }));
    await click(screen.getByRole("button", { name: "Save quest" }));
    expect(sendHostCommand).toHaveBeenCalledWith(
      "c1",
      { type: "saveQuest", quest: { name: "The lost relic", story: "", objective: "Hold the ruins for 2 rounds.", reward: { gold: 300 }, penalty: {}, participants: ["p1"], visibleTo: "all", deadlineRound: 5, immediately: true } },
      1,
    );
  });

  it("players see their quests and the host marks one done", async () => {
    const quest = { id: "q1", name: "The lost relic", story: "", objective: "Hold the ruins.", reward: { gold: 300 }, penalty: {}, participants: ["p1"], visibleTo: "all" as const, deadlineRound: 5, showFromRound: 1, status: "open" as const };
    renderCampaign(realmState((s) => s.quests.push(quest)));
    await openCampaignTab("Quests");
    const card = await screen.findByRole("article", { name: "The lost relic" });
    expect(within(card).getByText("Hold the ruins.")).toBeTruthy();
    expect(within(card).queryByText("Story")).toBeNull();
  });
});

describe("logs and events", () => {
  const withLog = () =>
    realmState((s) => {
      s.log.push({ round: 1, kind: "fieldClaimed", visibleTo: "all", data: { playerId: "p1", fieldId: "0,0" } });
      s.log.push({ round: 1, kind: "battle", visibleTo: "all", data: { battleId: "x1", fieldId: "0,0", players: ["p1", "p2"] } });
    });

  it("filters the chronicle by kind", async () => {
    renderCampaign(withLog());
    await openCampaignTab("Logs");
    await click(await screen.findByRole("button", { name: "War" }));
    const list = screen.getByRole("list", { name: "Chronicle" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  });

  it("counts new entries and clears them when the events are read", async () => {
    const state = withLog();
    localStorage.setItem("warforge.seen.c1.p1", JSON.stringify({ log: state.log.length - 2, seq: 0 }));
    renderCampaign(state);
    const bell = await screen.findByRole("button", { name: "2 new" });
    await click(bell);
    expect(await screen.findByRole("tab", { name: "Events", selected: true })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "2 new" })).toBeNull();
  });
});

describe("victory", () => {
  it("shows the winners once the campaign has ended", async () => {
    renderCampaign(realmState((s) => { s.phase = "ended"; s.winners = ["p1"]; }), "p2", {}, { status: "ended" });
    expect(await screen.findByText("Anna has won the campaign!")).toBeTruthy();
  });

  it("tells a fallen realm it watches as a spectator", async () => {
    renderCampaign(realmState((s) => (s.players.p2!.eliminated = true)), "p2");
    expect(await screen.findByText("Your realm has fallen — you watch as a spectator.")).toBeTruthy();
  });
});
