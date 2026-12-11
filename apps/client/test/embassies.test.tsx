import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { projectFor, type GameState } from "@warforge/engine";
import { eventText } from "../src/campaign/event-text.js";
import { i18n } from "../src/i18n/index.js";
import type { Localized } from "../src/state/localized.js";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

/** Advanced diplomacy on, fog off; Anna (p1) has researched the embassy. */
const state = (build: (s: GameState) => void = () => undefined) =>
  realmState((s) => {
    // A copy: the harness shares its settings object between tests.
    s.settings = { ...s.settings, advancedDiplomacy: true, fogOfWar: false };
    s.players.p1!.research.done.push("f1_m");
    build(s);
  });
const talks = (s: GameState) => s.diplomacy.negotiations.push({ parties: ["p1", "p2"], since: 1 });
const brandField = (s: GameState) => s.fieldOrder.find((id) => s.fields[id]!.ownerId === "p2")!;
const embassy = (s: GameState, readyRound: number, extensions: string[] = []) =>
  s.diplomacy.embassies.push({ id: "e1", ownerId: "p1", hostId: "p2", fieldId: brandField(s), readyRound, extensions });
const brandCard = async () => {
  await openCampaignTab("Diplomacy");
  return screen.findByRole("article", { name: "Brand" });
};
const region = (card: HTMLElement) => within(card).getByRole("region", { name: "Embassy" });

describe("embassies on the diplomacy page", () => {
  it("opens negotiations", async () => {
    const { sendCommand } = renderCampaign(state());
    const card = await brandCard();
    expect(within(region(card)).getByText("No negotiations yet.")).toBeTruthy();
    await click(within(region(card)).getByRole("button", { name: "Open negotiations" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "openNegotiations", to: "p2" }, 1, undefined);
  });

  it("names a negotiations offer on its way", async () => {
    renderCampaign(state((s) => s.diplomacy.offers.push({ id: "o1", from: "p1", to: "p2", kind: "negotiations", arrivesRound: 2, byHost: false })));
    await openCampaignTab("Diplomacy");
    const offers = await screen.findByRole("region", { name: "Offers" });
    expect(within(offers).getByText(/Negotiations/)).toBeTruthy();
    expect(within(region(await screen.findByRole("article", { name: "Brand" }))).getByText("Negotiations offered.")).toBeTruthy();
  });

  it("builds an embassy on a field of the other realm", async () => {
    let field = "";
    let at = "";
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        field = brandField(s);
        at = `${s.fields[field]!.q},${s.fields[field]!.r}`;
      }),
    );
    const card = await brandCard();
    expect(within(region(card)).getByText(/Negotiations open since round 1/)).toBeTruthy();
    await click(within(region(card)).getByRole("button", { name: "Build embassy" }));
    const sheet = await screen.findByRole("dialog", { name: "Build an embassy in Brand" });
    expect(within(sheet).getByText(/500 Gold/)).toBeTruthy();
    await click(within(sheet).getByRole("button", { name: new RegExp(`^Field ${at} ·`) }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "buildEmbassy", hostId: "p2", fieldId: field }, 1, undefined);
  });

  it("shows the building and then the extensions", async () => {
    renderCampaign(
      state((s) => {
        talks(s);
        embassy(s, 3);
      }),
    );
    expect(within(region(await brandCard())).getByText("Under construction, ready in round 3.")).toBeTruthy();
  });

  it("builds a researched extension and names the research of the others", async () => {
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        embassy(s, 1, ["peace_treaty"]);
        s.players.p1!.research.done.push("f1_g");
      }),
    );
    const box = region(await brandCard());
    expect(within(box).getAllByRole("listitem")).toHaveLength(5);
    expect(within(within(box).getByRole("listitem", { name: "Peace treaty" })).getByText("Built")).toBeTruthy();
    expect(within(within(box).getByRole("listitem", { name: "Blood pact" })).getByText(/Needs: Blood pact/)).toBeTruthy();
    await click(within(box).getByRole("button", { name: "Build Trade agreement" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "buildEmbassyExtension", embassyId: "e1", extensionId: "trade_agreement" }, 1, undefined);
  });

  it("explains that a treaty needs the embassy extension", async () => {
    renderCampaign(state((s) => s.players.p1!.research.done.push("f1_g")));
    const card = await brandCard();
    await act(async () => fireEvent.change(within(card).getByRole("combobox", { name: "Treaty for Brand" }), { target: { value: "trade_agreement" } }));
    expect(within(card).getByText(/embassy in this realm with that extension/)).toBeTruthy();
    expect((within(card).getByRole("button", { name: "Propose to Brand" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows no embassy and no gate without advanced diplomacy", async () => {
    renderCampaign(
      realmState((s) => {
        s.players.p1!.research.done.push("f1_g");
      }),
    );
    const card = await brandCard();
    expect(within(card).queryByRole("region", { name: "Embassy" })).toBeNull();
    await act(async () => fireEvent.change(within(card).getByRole("combobox", { name: "Treaty for Brand" }), { target: { value: "trade_agreement" } }));
    expect((within(card).getByRole("button", { name: "Propose to Brand" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("expels a foreign embassy after asking", async () => {
    const { sendCommand } = renderCampaign(
      state((s) => {
        talks(s);
        s.diplomacy.embassies.push({ id: "e2", ownerId: "p2", hostId: "p1", fieldId: s.fieldOrder.find((id) => s.fields[id]!.ownerId === "p1")!, readyRound: 1, extensions: [] });
      }),
    );
    const box = region(await brandCard());
    expect(within(box).getByText(/Embassy of Brand in your realm/)).toBeTruthy();
    await click(within(box).getByRole("button", { name: "Expel" }));
    const dialog = await screen.findByRole("dialog", { name: "Expel the embassy of Brand?" });
    expect(within(dialog).getByText(/nothing is refunded/)).toBeTruthy();
    await click(within(dialog).getByRole("button", { name: "Expel" }));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "expelEmbassy", embassyId: "e2" }, 1, undefined);
  });
});

describe("embassies elsewhere in the app", () => {
  /** Anna's embassy on a plain field of Brand next to nothing else. */
  const onMap = (readyRound: number) =>
    state((s) => {
      talks(s);
      const free = s.fieldOrder.find((id) => !s.fields[id]!.ownerId && s.fields[id]!.buildings.length === 0 && s.fields[id]!.terrain === "plains")!;
      s.fields[free]!.ownerId = "p2";
      s.diplomacy.embassies.push({ id: "e1", ownerId: "p1", hostId: "p2", fieldId: free, readyRound, extensions: [] });
    });
  const hexOf = (s: GameState) => {
    const f = s.fields[s.diplomacy.embassies[0]!.fieldId]!;
    return screen.getAllByRole("button").find((b) => b.getAttribute("aria-label")?.startsWith(`Field ${f.q},${f.r} `))!;
  };

  for (const theme of ["fantasy", "scifi"] as const) {
    it(`flags the embassy on the atlas (${theme})`, async () => {
      useSettings.setState({ theme });
      const s = onMap(1);
      renderCampaign(s);
      await openCampaignTab("Atlas");
      await screen.findByRole("group", { name: "Atlas" });
      const hex = hexOf(s);
      expect(hex.querySelector('[data-testid="embassy-flag"]')!.getAttribute("opacity")).toBe("1");
      expect(hex.querySelector("use")).toBeTruthy();
      await click(hex);
      expect(await screen.findByText("Embassy of Anna")).toBeTruthy();
    });
  }

  it("dims the flag while the embassy is built", async () => {
    const s = onMap(3);
    renderCampaign(s);
    await openCampaignTab("Atlas");
    await screen.findByRole("group", { name: "Atlas" });
    expect(hexOf(s).querySelector('[data-testid="embassy-flag"]')!.getAttribute("opacity")).toBe("0.5");
  });

  it("names the embassy staff in the economy", async () => {
    renderCampaign(onMap(1));
    await openCampaignTab("Economy");
    expect(await screen.findByText("Envoys: 1")).toBeTruthy();
  });

  it("names no envoys without an embassy", async () => {
    renderCampaign(state());
    await openCampaignTab("Economy");
    await screen.findByText(/Workers/);
    expect(screen.queryByText(/Envoys/)).toBeNull();
  });

  it("words every embassy event in English and German", () => {
    const s = onMap(1);
    const mode = crownsMode();
    const view = projectFor(s, mode, "p1");
    const loc = (x: Localized | undefined | null) => x?.en ?? "";
    for (const lang of ["en", "de"] as const) {
      const t = i18n.getFixedT(lang);
      for (const kind of ["embassyBuilt", "embassyExtension", "embassyExpelled", "embassyLost"]) {
        const text = eventText({ round: 1, kind, visibleTo: ["p1", "p2"], data: { playerId: "p1", to: "p2", extensionId: "spy_network", ownerId: "p1", hostId: "p2" } }, view, mode, loc, t);
        expect(text, `${lang} ${kind}`).toMatch(/Anna/);
        expect(text, `${lang} ${kind}`).toMatch(/Brand/);
      }
      expect(eventText({ round: 1, kind: "embassyExtension", visibleTo: ["p1"], data: { playerId: "p1", to: "p2", extensionId: "spy_network" } }, view, mode, loc, t)).toMatch(/Spy network/);
      expect(eventText({ round: 1, kind: "offerAnswered", visibleTo: ["p1"], data: { kind: "negotiations", to: "p2", accepted: true } }, view, mode, loc, t)).not.toMatch(/negotiations\)/);
    }
  });
});
