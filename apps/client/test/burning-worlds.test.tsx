import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { adjacentIds, createGame, encodeMapKey, endRound, modeSummary, projectFor, weightKeys, type GameState } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { BuildPanel } from "../src/campaign/BuildPanel.js";
import { effectLines } from "../src/campaign/economy-text.js";
import { FieldSheet } from "../src/map/FieldSheet.js";
import { fieldLabel } from "../src/map/field-label.js";
import { i18n, initI18n } from "../src/i18n/index.js";
import { TERRAIN_GLYPHS } from "../src/map/terrain-icons.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { click, harnessSettings, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

let cached: ModeData | undefined;
const burning = () => (cached ??= loadBundledModes()["burning-worlds"]!);
const MEMBERS = [
  { userId: "u1", displayName: "Anna", playerId: "p1", factionId: "gang_1", color: "#e8545b" },
  { userId: "u2", displayName: "Brand", playerId: "p2", factionId: "gang_2", color: "#5b8fd1" },
];
function gangs(prepare?: (s: GameState) => void): GameState {
  const mode = burning();
  const s = createGame({
    mode,
    settings: { ...harnessSettings, startingGold: 1000, mapKey: encodeMapKey({ seed: 2026, ...mode.mapgen.defaults }, weightKeys(mode)) },
    players: [
      { id: "p1", name: "Anna", factionId: "gang_1", color: "#e8545b" },
      { id: "p2", name: "Brand", factionId: "gang_2", color: "#5b8fd1" },
    ],
  });
  prepare?.(s);
  return s;
}
const show = (s: GameState, as: "p1" | "host" = "p1") => renderCampaign(s, as, {}, { modeId: "burning-worlds", members: MEMBERS }, burning());
/** The page names in the row of a menu group. */
async function pagesOf(group: string): Promise<string[]> {
  const sections = await screen.findByRole("tablist", { name: "Sections" });
  await act(async () => fireEvent.click(within(sections).getByRole("tab", { name: group })));
  const row = screen.queryByRole("tablist", { name: group });
  return row ? within(row).getAllByRole("tab").map((t) => t.textContent ?? "") : [];
}

describe("Burning Worlds screens (0.11.0)", () => {
  it("has no pages for diplomacy, edicts, abilities or the market", async () => {
    show(gangs());
    expect(await pagesOf("Realm")).toEqual(["Economy", "Research"]);
    expect(await pagesOf("Court")).not.toContain("Diplomacy");
  });

  it("keeps every page in Crowns and Blades", async () => {
    renderCampaign(realmState());
    const realm = await pagesOf("Realm");
    for (const page of ["Economy", "Research", "Abilities", "Market", "Edicts"]) expect(realm).toContain(page);
    expect(await pagesOf("Court")).toContain("Diplomacy");
  });

  it("shows Credits and no population, food or research points on the overview and the economy", async () => {
    show(gangs());
    await openCampaignTab("Overview");
    expect(screen.getByRole("listitem", { name: "Credits" })).toBeTruthy();
    expect(screen.queryByText(/Population/)).toBeNull();
    await openCampaignTab("Economy");
    expect(screen.queryByText(/Population/)).toBeNull();
    expect(screen.queryByText(/Food|Research points|Prestige/)).toBeNull();
  });

  it("shows no army population", async () => {
    show(gangs());
    await openCampaignTab("Armies");
    expect(screen.queryByText(/population|people/i)).toBeNull();
  });

  it("prices research in Credits and lets a gang research with them", async () => {
    const { sendCommand } = show(gangs());
    await openCampaignTab("Research");
    expect(screen.queryByText(/research points|RP\b/i)).toBeNull();
    const node = screen.getByRole("listitem", { name: "Fortified hideout" });
    expect(within(node).getByText("300 Credits")).toBeTruthy();
    await click(within(node).getByRole("button", { name: /Research/ }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "research", nodeId: "t1_d" }, 1, undefined);
  });

  it("names the hideout level's Credits in the research info, not people or research points", async () => {
    show(gangs());
    await openCampaignTab("Research");
    const node = screen.getByRole("listitem", { name: "Fortified hideout" });
    await click(within(node).getByRole("button", { name: "About Fortified hideout" }));
    expect(within(node).getByText(/100 Credits per round/)).toBeTruthy();
    expect(within(node).queryByText(/people|research points/i)).toBeNull();
  });

  it("offers claiming for AP only", () => {
    const s = gangs();
    const mode = burning();
    const mine = new Set(s.fieldOrder.filter((id) => s.fields[id]!.ownerId === "p1"));
    const field = s.fieldOrder.map((id) => s.fields[id]!).find((f) => !f.ownerId && mode.terrain[f.terrain]!.claimable && [...mine].some((m) => adjacentIds(s, m).includes(f.id)))!;
    field.controlBy.p1 = 100;
    const view = projectFor(s, mode, "p1");
    renderApp(<FieldSheet field={view.fields.find((f) => f.id === field.id)!} view={view} mode={mode} activeForce={null} canAct busy={false} error={null} onCommand={() => {}} />);
    expect(screen.getByRole("button", { name: "Claim (1 AP)" })).toBeTruthy();
  });

  it("asks no merchant threshold or advanced diplomacy in the wizard, and starts with the gang map", async () => {
    const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
    const summary = modeSummary(burning());
    expect(summary).toMatchObject({ diplomacy: false, merchants: false });
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [summary] }) });
    await screen.findByText("Burning Worlds");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Ash and Iron" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    expect(screen.queryByLabelText(/merchant/i)).toBeNull();
    expect(screen.queryByLabelText(/advanced diplomacy/i)).toBeNull();
    expect(screen.getByLabelText("Starting gold")).toBeTruthy();
  });

  it("keeps both in the wizard for Crowns and Blades", async () => {
    const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
    const summary = modeSummary(loadBundledModes()["crowns-and-blades"]!);
    expect(summary).toMatchObject({ diplomacy: true, merchants: true });
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [summary] }) });
    await screen.findByText("Crowns and Blades");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Ash and Iron" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    expect(screen.getAllByLabelText(/merchant/i).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/advanced diplomacy/i)).toBeTruthy();
  });

  it("charts only Credits in the chronicle and offers no merchant filter", async () => {
    const mode = burning();
    let s = gangs();
    for (let i = 0; i < 2; i++) s = endRound(s, mode).state;
    show(s);
    await openCampaignTab("Logs");
    expect(screen.queryByRole("button", { name: "Merchants" })).toBeNull();
    await click(await screen.findByRole("button", { name: "Economy" }));
    const chart = screen.getByRole("region", { name: "Resources over the rounds" });
    expect(within(chart).getByText(/Credits/)).toBeTruthy();
    expect(within(chart).queryByText(/Food|Research/)).toBeNull();
  });

  it("draws a sign for every territory type", () => {
    for (const id of Object.keys(burning().terrain)) expect(TERRAIN_GLYPHS[id], id).toBeTruthy();
  });

  it("calls a field a territory on its hex map", () => {
    initI18n("en");
    const loc = (x: { en: string } | null | undefined) => x?.en ?? "";
    expect(fieldLabel(i18n.t.bind(i18n), loc, burning(), { id: "K-251", q: 2, r: -1 })).toBe("Territory 2,-1");
    expect(fieldLabel(i18n.t.bind(i18n), loc, burning(), { id: "K-251", q: 2, r: -1 }, { field: "Turf" })).toBe("Turf 2,-1");
    expect(fieldLabel(i18n.t.bind(i18n), loc, loadBundledModes()["crowns-and-blades"]!, { id: "K-251", q: 2, r: -1 })).toBe("Field 2,-1");
  });

  it("says Credits, not gold, on building cards, the treasury and the recruit form", async () => {
    initI18n("en");
    const loc = (x: { en: string } | null | undefined) => x?.en ?? "";
    expect(effectLines(burning(), loc, i18n.t.bind(i18n), { goldPerRound: 30 })).toEqual(["+30 Credits per round"]);
    expect(effectLines(loadBundledModes()["crowns-and-blades"]!, loc, i18n.t.bind(i18n), { goldPerRound: 30 })).toEqual(["+30 gold per round"]);
    show(gangs());
    await openCampaignTab("Economy");
    expect(screen.getByText("Treasury holds at most 3000 Credits")).toBeTruthy();
    await openCampaignTab("Armies");
    await click(screen.getByRole("button", { name: "Recruit" }));
    const sheet = await screen.findByRole("dialog", { name: "Recruit" });
    fireEvent.change(within(sheet).getByLabelText("Credits price (points)"), { target: { value: "150" } });
    expect(within(sheet).getByRole("button", { name: "Recruit for 150 Credits" })).toBeTruthy();
    expect(within(sheet).getByText("Ready in 1 round")).toBeTruthy();
    expect(within(sheet).queryByText(/population/)).toBeNull();
  });

  it("offers Build here only where a territory still has room", () => {
    const mode = burning();
    const s = gangs();
    const home = s.fieldOrder.find((id) => s.fields[id]!.buildings.some((b) => b.typeId === "capital") && s.fields[id]!.ownerId === "p1")!;
    const [empty, full] = s.fieldOrder.filter((id) => s.fields[id]!.ownerId === "p1" && id !== home);
    s.fields[full!]!.buildings.push({ id: "b-test", typeId: "dive_bar", extensions: [] });
    const view = projectFor(s, mode, "p1");
    const sheet = (id: string) => {
      const r = renderApp(<FieldSheet field={view.fields.find((f) => f.id === id)!} view={view} mode={mode} activeForce={null} canAct busy={false} error={null} onCommand={() => {}} onBuild={() => {}} />);
      const has = !!screen.queryByRole("button", { name: "Build here" });
      r.unmount();
      return has;
    };
    expect(sheet(empty!)).toBe(true);
    expect(sheet(full!)).toBe(false);
    expect(sheet(home)).toBe(false);
  });

  it("names the hideout and the territory in research and the build panel, and leaves the diplomacy hint out", async () => {
    show(gangs());
    await openCampaignTab("Research");
    const node = screen.getByRole("listitem", { name: "Fortified hideout" });
    expect(within(node).getByText("Unlocks: Hideout: Fortified hideout")).toBeTruthy();
    await openCampaignTab("Messages");
    expect(screen.queryByText(/Diplomacy tab/)).toBeNull();
  });

  it("titles the build panel with the territory", async () => {
    const mode = burning();
    const s = gangs();
    const field = s.fieldOrder.map((id) => s.fields[id]!).find((f) => f.ownerId === "p1" && f.buildings.length === 0)!;
    const view = projectFor(s, mode, "p1");
    renderApp(<BuildPanel target={{ fieldId: field.id }} view={view} mode={mode} busy={false} onClose={() => {}} onCommand={() => {}} />);
    expect(await screen.findByText(`Build on Territory ${field.q},${field.r}`)).toBeTruthy();
  });
});
