import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyFactionConfig, createGame, encodeMapKey, modeSummary, weightKeys } from "@warforge/engine";
import type { FactionTypeDef, ModeData } from "@warforge/modes";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { JoinScreen } from "../src/screens/JoinScreen.js";
import { useSettings } from "../src/state/settings.js";
import { harnessSettings, openCampaignTab, renderCampaign } from "./campaign-harness.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const TYPE: FactionTypeDef = {
  name: { en: "Smiths", de: "Schmiede" },
  text: { en: "Makers of everything.", de: "Macher von allem." },
  resource: { name: { en: "Scrap", de: "Schrott" } },
  research: [1, 2, 3, 4].map((n) => ({ name: { en: `Works ${n}`, de: `Werk ${n}` }, cost: n * 10 })),
  abilities: [
    { name: { en: "Levy", de: "Abgabe" }, text: { en: "+5 Credits per territory every round.", de: "+5 Credits pro Gebiet jede Runde." }, effects: { creditsPerField: 5 } },
    ...[2, 3, 4].map((n) => ({ name: { en: `Skill ${n}`, de: `Kunst ${n}` }, text: { en: "At the table: a rule.", de: "Am Tisch: eine Regel." }, effects: {} })),
  ],
};
function typedMode(): ModeData {
  const m = structuredClone(loadBundledModes()["burning-worlds@0.1.0"]!) as ModeData;
  m.factionTypes = { smiths: TYPE };
  return applyFactionConfig(m, { factions: [{ name: "Ash Kings", typeId: "smiths" }, { name: "Rust Saints", typeId: "smiths" }] });
}

describe("faction abilities on screen (0.13.0)", () => {
  it("the overview shows the viewer's faction: type, special resource and abilities", async () => {
    const m = typedMode();
    const s = createGame({ mode: m, settings: { ...harnessSettings, mapKey: encodeMapKey({ seed: 4, ...m.mapgen.defaults }, weightKeys(m)) }, players: [
      { id: "p1", name: "Anna", factionId: "faction_1", color: "#e8545b" },
      { id: "p2", name: "Brand", factionId: "faction_2", color: "#5b8fd1" },
    ] });
    s.players.p1!.resources.faction_resource = 7;
    renderCampaign(s, "p1", {}, { modeId: "burning-worlds" }, m);
    await openCampaignTab("Overview");
    const card = screen.getByRole("region", { name: "Your faction" });
    expect(within(card).getByRole("heading", { name: "Ash Kings" })).toBeTruthy();
    expect(within(card).getByText(/Smiths/)).toBeTruthy();
    expect(within(card).getByText("Makers of everything.")).toBeTruthy();
    expect(within(card).getByText("Scrap: 7")).toBeTruthy();
    expect(within(card).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Levy: +5 Credits per territory every round.", "Skill 2: At the table: a rule.", "Skill 3: At the table: a rule.", "Skill 4: At the table: a rule."]);
  });

  it("the mode summary carries every faction's abilities and type", () => {
    const sum = modeSummary(typedMode());
    expect(sum.factions[0]).toMatchObject({ id: "faction_1", type: "smiths" });
    expect(sum.factions[0]!.abilities!.map((a) => a.en)[0]).toBe("Levy: +5 Credits per territory every round.");
  });

  it("the join screen shows the abilities of the chosen faction", async () => {
    const sum = modeSummary(typedMode());
    const backend = fakeBackend(user, {
      listModes: async () => [sum],
      previewInvite: async () => ({ id: "c1", name: "Dust", modeId: "burning-worlds", status: "setup", playerCount: 4, joinedCount: 0, allowDuplicateFactions: false, takenFactions: [], takenColors: [], factions: sum.factions }),
    });
    renderApp(<JoinScreen />, { backend });
    fireEvent.change(screen.getByLabelText("Invite code"), { target: { value: "7qk2m9xa" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Find campaign" })));
    await act(async () => fireEvent.click(within(await screen.findByRole("radiogroup", { name: "Faction" })).getByRole("radio", { name: /Rust Saints/ })));
    const box = screen.getByRole("region", { name: "Abilities of Rust Saints" });
    expect(within(box).getByText("Levy: +5 Credits per territory every round.")).toBeTruthy();
  });
});

describe("the faction creator explains each type (0.13.0)", () => {
  it("shows the chosen type's role and its abilities", async () => {
    const { CreateWizard } = await import("../src/screens/CreateWizard/index.js");
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(typedMode())] }) });
    await screen.findByText("Burning Worlds");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Dust" } });
    for (let i = 0; i < 10 && !screen.queryByRole("heading", { name: "Faction creator" }); i++) await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "New faction" })));
    expect(screen.getByText("Makers of everything.")).toBeTruthy();
    expect(screen.getByText(/Levy · Skill 2 · Skill 3 · Skill 4/)).toBeTruthy();
  });
});
