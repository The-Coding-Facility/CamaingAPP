import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const capitalOf = (s: GameState, pid = "p1") => Object.values(s.fields).find((f) => f.ownerId === pid && f.buildings.some((b) => b.typeId === "capital"))!;

/** Anna's capital field with a farm (orchard built, large field 1 round away), a switched-off lumber camp and a smithy being built. */
function busyCapital(prepare?: (s: GameState) => void) {
  let fieldId = "";
  const s = realmState((st) => {
    const f = capitalOf(st);
    fieldId = f.id;
    f.buildings.push(
      { id: "farm1", typeId: "farm", extensions: ["orchard"], pendingExtensions: [{ id: "large_field", roundsLeft: 1 }] },
      { id: "lum1", typeId: "lumber_camp", extensions: [], off: ["self"] },
      { id: "sm1", typeId: "smithy", extensions: [], roundsLeft: 2 },
    );
    prepare?.(st);
  });
  return { s, fieldId };
}

async function openSheet(s: GameState, fieldId: string, as: "p1" | "p2" = "p1") {
  renderCampaign(s, as);
  await openCampaignTab("Atlas");
  await screen.findByRole("group", { name: "Atlas" });
  const f = s.fields[fieldId]!;
  await click(screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${f.q},${f.r} `))!);
  return screen.findByRole("region", { name: `Field ${f.q},${f.r}` });
}

const cardsIn = (sheet: HTMLElement, name = "Buildings") => within(within(sheet).getByRole("list", { name })).getAllByRole("button");
const card = (sheet: HTMLElement, name: RegExp) => cardsIn(sheet).find((b) => name.test(b.getAttribute("aria-label") ?? ""))!;

describe("building cards in the field sheet (0.9.0)", () => {
  it("shows one card per building with its sign, inactive in red and construction with a hammer", async () => {
    const { s, fieldId } = busyCapital();
    const sheet = await openSheet(s, fieldId);
    const mode = crownsMode();
    const labels = cardsIn(sheet).map((b) => b.getAttribute("aria-label"));
    expect(labels).toHaveLength(4);
    expect(labels[0]).toMatch(/^Fortified City/);
    expect(labels[1]).toMatch(/^Farm/);
    expect(labels[2]).toMatch(/^Lumber camp/);
    expect(labels[3]).toMatch(/^Smithy/);
    expect(card(sheet, /^Farm/).querySelector(`[data-glyph="${mode.buildings.farm!.icon}"]`)).toBeTruthy();
    const lumber = card(sheet, /^Lumber camp/);
    expect(lumber.getAttribute("data-state")).toBe("inactive");
    expect(lumber.getAttribute("aria-label")).toMatch(/inactive/);
    const smithy = card(sheet, /^Smithy/);
    expect(smithy.getAttribute("data-state")).toBe("building");
    expect(smithy.querySelector('[data-testid="card-construction"]')!.textContent).toBe("2");
    expect(smithy.querySelector('[data-glyph="hammer"]')).toBeTruthy();
    expect(card(sheet, /^Farm/).getAttribute("data-state")).toBe("normal");
  });

  it("turns a card to show its extensions and what they do", async () => {
    const { s, fieldId } = busyCapital();
    const sheet = await openSheet(s, fieldId);
    const farm = card(sheet, /^Farm/);
    expect(farm.getAttribute("aria-pressed")).toBe("false");
    await act(async () => fireEvent.click(farm));
    expect(farm.getAttribute("aria-pressed")).toBe("true");
    const back = within(farm).getByTestId("card-back");
    const slots = back.querySelectorAll("[data-slot]");
    expect(slots).toHaveLength(crownsMode().rules.economy.maxExtensions);
    expect(slots[0]!.getAttribute("data-slot")).toBe("orchard");
    expect(slots[0]!.querySelector(`[data-glyph="${crownsMode().buildings.farm!.extensions.orchard!.icon}"]`)).toBeTruthy();
    expect(slots[1]!.getAttribute("data-slot")).toBe("large_field");
    expect(slots[1]!.querySelector('[data-glyph="hammer"]')).toBeTruthy();
    expect(slots[1]!.textContent).toContain("1");
    expect(within(back).getByText("Orchard: +20 food per harvest")).toBeTruthy();
    expect(within(back).getByText("Large field (1 round): +60 food per harvest")).toBeTruthy();
  });

  it("shows an empty hexagon for a free extension slot", async () => {
    const { s, fieldId } = busyCapital((st) => {
      const farm = capitalOf(st).buildings.find((b) => b.id === "farm1")!;
      delete farm.pendingExtensions;
    });
    const sheet = await openSheet(s, fieldId);
    const farm = card(sheet, /^Farm/);
    await act(async () => fireEvent.click(farm));
    const back = within(farm).getByTestId("card-back");
    expect(back.querySelectorAll('[data-slot="free"]')).toHaveLength(1);
    expect(within(back).getByText("Free slot")).toBeTruthy();
  });

  it("keeps one card turned at a time", async () => {
    const { s, fieldId } = busyCapital();
    const sheet = await openSheet(s, fieldId);
    const farm = card(sheet, /^Farm/);
    const smithy = card(sheet, /^Smithy/);
    await act(async () => fireEvent.click(farm));
    await act(async () => fireEvent.click(smithy));
    expect(farm.getAttribute("aria-pressed")).toBe("false");
    expect(smithy.getAttribute("aria-pressed")).toBe("true");
    await act(async () => fireEvent.click(smithy));
    expect(smithy.getAttribute("aria-pressed")).toBe("false");
  });

  it("turns without animation when motion is reduced", async () => {
    const { s, fieldId } = busyCapital();
    let sheet = await openSheet(s, fieldId);
    expect(card(sheet, /^Farm/).className).toContain("wf-card-instant");
    document.body.innerHTML = "";
    useSettings.setState({ reduceMotion: false });
    sheet = await openSheet(s, fieldId);
    expect(card(sheet, /^Farm/).className).not.toContain("wf-card-instant");
  });

  it("shows another realm only its finished buildings, none of them inactive", async () => {
    const { s, fieldId } = busyCapital((st) => (st.settings = { ...st.settings, fogOfWar: false }));
    const sheet = await openSheet(s, fieldId, "p2");
    const labels = cardsIn(sheet).map((b) => b.getAttribute("aria-label") ?? "");
    expect(labels.some((l) => /^Smithy/.test(l))).toBe(false);
    expect(labels.some((l) => /^Lumber camp/.test(l))).toBe(true);
    for (const b of cardsIn(sheet)) expect(b.getAttribute("data-state")).toBe("normal");
    const farm = card(sheet, /^Farm/);
    await act(async () => fireEvent.click(farm));
    expect(within(farm).getByTestId("card-back").querySelector('[data-glyph="hammer"]')).toBeNull();
  });

  it("speaks German", async () => {
    const { s, fieldId } = busyCapital((st) => {
      delete capitalOf(st).buildings.find((b) => b.id === "farm1")!.pendingExtensions;
    });
    await openSheet(s, fieldId);
    await act(async () => useSettings.setState({ language: "de" }));
    const f = s.fields[fieldId]!;
    const sheet = screen.getByRole("region", { name: `Feld ${f.q},${f.r}` });
    const farm = cardsIn(sheet, "Gebäude").find((b) => /^Hof/.test(b.getAttribute("aria-label") ?? ""))!;
    expect(cardsIn(sheet, "Gebäude").find((b) => /^Holzfällerlager/.test(b.getAttribute("aria-label") ?? ""))!.getAttribute("aria-label")).toMatch(/inaktiv/);
    await act(async () => fireEvent.click(farm));
    expect(within(farm).getByText("Freier Platz")).toBeTruthy();
  });
});
