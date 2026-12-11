import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { neighbors, type GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

/** An unclaimed, claimable field next to Anna's capital. */
function borderField(s: GameState): string {
  const cap = Object.values(s.fields).find((f) => f.ownerId === "p1" && f.buildings.some((b) => b.typeId === "capital"))!;
  const at = new Map(Object.values(s.fields).map((f) => [`${f.q},${f.r}`, f]));
  return neighbors(cap)
    .map((n) => at.get(`${n.q},${n.r}`))
    .find((f) => f && f.ownerId === null && crownsMode().terrain[f.terrain]?.claimable && !Object.values(s.forces).some((x) => x.fieldId === f.id))!.id;
}
const sheetFor = async (s: GameState, field: string) => {
  renderCampaign(s);
  await openCampaignTab("Atlas");
  await screen.findByRole("group", { name: "Atlas" });
  const f = s.fields[field]!;
  await click(screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${f.q},${f.r} `))!);
  return screen.findByRole("region", { name: `Field ${f.q},${f.r}` });
};
const force = (s: GameState, fieldId: string) =>
  (s.forces.x1 = { id: "x1", ownerId: "p1", name: "Scouts", fieldId, soldiers: [{ id: "s1", kind: "unit", name: "Scouts", typeId: "infantry", models: 5, points: 50, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} });

describe("control in the field sheet", () => {
  it("explains border control and when the field can be claimed", async () => {
    let field = "";
    const s = realmState((st) => {
      field = borderField(st);
      st.fields[field]!.controlBy.p1 = 25;
    });
    const sheet = await sheetFor(s, field);
    expect(within(sheet).getByText("You control 25 % of this field.")).toBeTruthy();
    expect(within(sheet).getByText("+25 % per round (borders your land)")).toBeTruthy();
    expect(within(sheet).getByText("Claimable in 3 rounds.")).toBeTruthy();
    expect(within(sheet).getByText("Needs 100 % control.")).toBeTruthy();
    expect((within(sheet).getByRole("button", { name: /^Claim/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("counts a force standing there", async () => {
    let field = "";
    const s = realmState((st) => {
      field = borderField(st);
      force(st, field);
    });
    const sheet = await sheetFor(s, field);
    expect(within(sheet).getByText("+50 % per round (borders your land, your force stands here)")).toBeTruthy();
    expect(within(sheet).getByText("Claimable in 2 rounds.")).toBeTruthy();
  });

  it("says how to gain control where nothing grows", async () => {
    let field = "";
    const s = realmState((st) => {
      st.settings = { ...st.settings, fogOfWar: false };
      const cap = Object.values(st.fields).find((f) => f.ownerId === "p1")!;
      field = Object.values(st.fields).find((f) => f.ownerId === null && crownsMode().terrain[f.terrain]?.claimable && Math.abs(f.q - cap.q) + Math.abs(f.r - cap.r) > 4)!.id;
    });
    const sheet = await sheetFor(s, field);
    expect(within(sheet).getByText("Move a force here to gain control.")).toBeTruthy();
  });

  it("enables the claim at full control without a reason line", async () => {
    let field = "";
    const s = realmState((st) => {
      field = borderField(st);
      st.fields[field]!.controlBy.p1 = 100;
    });
    const sheet = await sheetFor(s, field);
    expect((within(sheet).getByRole("button", { name: /^Claim/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(within(sheet).queryByText(/Needs 100 %/)).toBeNull();
  });
});

describe("income and menu", () => {
  it("lists gold per head and capital prestige on the economy page", async () => {
    const s = realmState();
    renderCampaign(s);
    await openCampaignTab("Economy");
    const gold = await screen.findByRole("button", { name: /^Gold/ });
    await act(async () => fireEvent.click(gold));
    const pop = s.players.p1!.resources.population!;
    const row = screen.getAllByText("Population").find((el) => el.closest("[role=listitem]")?.contains(gold))!;
    expect(row.parentElement!.textContent).toContain(String(pop * 5));
    const prestige = screen.getByRole("button", { name: /^Prestige/ });
    await act(async () => fireEvent.click(prestige));
    expect(screen.getAllByText("Capital").some((el) => el.closest("[role=listitem]")?.contains(prestige))).toBe(true);
  });

  it("names the map group Atlas in Fantasy", async () => {
    useSettings.setState({ theme: "fantasy" });
    renderCampaign(realmState());
    const sections = await screen.findByRole("tablist", { name: "Sections" });
    expect(within(sections).getByRole("tab", { name: "Atlas" })).toBeTruthy();
    expect(within(sections).queryByRole("tab", { name: "Map" })).toBeNull();
    await act(async () => useSettings.setState({ language: "de" }));
    expect(await within(sections).findByRole("tab", { name: "Atlas" })).toBeTruthy();
  });

  it("keeps Map in Sci-Fi", async () => {
    renderCampaign(realmState());
    const sections = await screen.findByRole("tablist", { name: "Sections" });
    expect(within(sections).getByRole("tab", { name: "Map" })).toBeTruthy();
  });
});
