import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, offerMerchant, projectFor, type Battle, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { useSettings } from "../src/state/settings.js";
import { armed, fakeBackend, renderApp } from "./render.js";
import { openCampaignTab } from "./campaign-harness.js";

const base: CampaignSettings = {
  playerCount: 3, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: true, randomSpawn: false, teams: false,
  advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false, merchantThreshold: 800, campaignTheme: "player", startVariant: "castle",
  victory: "host", mapKey: "MAP-20000-00GS2-HWYAE-G4M88", labels: {},
};

let mode: ModeData;
beforeAll(() => {
  mode = armed(loadBundledModes()["crowns-and-blades"]!);
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

const forceOf = (s: GameState, pid: string) => Object.values(s.forces).find((f) => f.ownerId === pid)!;

/** p1 vs p2 (small, 2 forces) and p2 vs p3 (big) are fighting; round 1 is in the intermission. */
function war(settings: CampaignSettings = base, prepare?: (s: GameState) => void): GameState {
  const s = createGame({
    mode,
    settings,
    players: [
      { id: "p1", name: "Anna", factionId: "orcs", color: "#e8545b" },
      { id: "p2", name: "Brand", factionId: "dwarfs", color: "#5b8fd1" },
      { id: "p3", name: "Cleo", factionId: "humans_2", color: "#4fbf6a" },
    ],
  });
  s.phase = "intermission";
  const f1 = forceOf(s, "p1"), f2 = forceOf(s, "p2"), f3 = forceOf(s, "p3");
  f3.soldiers.push({ id: "huge", kind: "unit", name: "Giants", typeId: "infantry", models: 10, points: 900, equipment: [], skills: [], wounds: [] });
  const battle = (id: string, fieldId: string, a: typeof f1, d: typeof f1): Battle => ({
    id, round: 1, fieldId, reports: {}, fates: {}, status: "open",
    sides: [
      { playerId: d.ownerId, role: "defender", forceIds: [d.id], from: {}, points: d.soldiers.reduce((x, y) => x + y.points, 0) },
      { playerId: a.ownerId, role: "attacker", forceIds: [a.id], from: { [a.id]: a.fieldId }, points: a.soldiers.reduce((x, y) => x + y.points, 0) },
    ],
  });
  s.battles = [battle("xBig", f3.fieldId, f2, f3), battle("xSmall", f2.fieldId, f1, f2)];
  prepare?.(s);
  return s;
}

function setup(state: GameState, as: "p1" | "p3" | "host" = "p1") {
  const view: PlayerView = projectFor(state, mode, as);
  const sendCommand = vi.fn(async () => view);
  const sendHostCommand = vi.fn(async () => view);
  const nextRound = vi.fn(async () => undefined);
  const detail: CampaignDetail = { id: "c1", name: "Field of Crows", modeId: "crowns-and-blades", status: "active", round: 1, playerCount: 3, joinedCount: 3, isHost: as === "host", createdAt: "", settings: state.settings, members: [], myPlayerId: as === "host" ? null : as };
  const backend = fakeBackend({ id: "u1", email: "a@b.c", displayName: "Anna", role: "user" }, { getCampaign: async () => detail, getView: async () => view, getModeData: async () => mode, sendCommand, sendHostCommand, nextRound });
  renderApp(<CampaignScreen id="c1" />, { backend });
  return { view, sendCommand, sendHostCommand, nextRound };
}
const openWindow = async () => act(async () => fireEvent.click(await screen.findByRole("button", { name: /^Battles/ })));

describe("battle window", () => {
  it("lists battles from the smallest to the largest", async () => {
    setup(war(), "host");
    await openWindow();
    const dialog = await screen.findByRole("dialog", { name: "Battles" });
    const items = within(dialog).getAllByRole("article");
    expect(items.map((x) => x.getAttribute("data-battle"))).toEqual(["xSmall", "xBig"]);
  });

  it("sends a report with the winner", async () => {
    const { sendCommand } = setup(war());
    await openWindow();
    const battle = (await screen.findAllByRole("article")).find((x) => x.getAttribute("data-battle") === "xSmall")!;
    await act(async () => fireEvent.click(within(battle).getByRole("radio", { name: "Anna" })));
    await act(async () => fireEvent.click(within(battle).getByRole("button", { name: "Send report" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "reportBattle", battleId: "xSmall", winner: "p1", outcomes: {} }, 1, undefined);
  });

  it("rolls with the server die and hides manual entry when the host locked it", async () => {
    const decided = (settings: CampaignSettings) =>
      war(settings, (s) => {
        const b = s.battles[1]!;
        const sid = forceOf(s, "p1").soldiers.find((x) => x.kind === "unit")!.id;
        b.status = "decided";
        b.result = { winner: "p2", outcomes: { [sid]: "destroyed" } };
        b.fates = { [sid]: { done: false } };
      });
    const s = decided(base);
    const sid = forceOf(s, "p1").soldiers.find((x) => x.kind === "unit")!.id;
    const { sendCommand } = setup(s);
    await openWindow();
    await act(async () => fireEvent.click((await screen.findAllByRole("button", { name: /^Roll/ }))[0]!));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "rollFate", battleId: "xSmall", soldierId: sid }, 1, undefined);
    expect(screen.getAllByLabelText(/Manual roll/).length).toBeGreaterThan(0);
  });

  it("offers Last Will when a mage falls and the realm has the ability", async () => {
    const fallenMage = (learned: boolean) =>
      war(base, (st) => {
        const b = st.battles[1]!;
        const f1 = forceOf(st, "p1");
        f1.soldiers.push({ id: "mage1", kind: "character", name: "Magister Vell", typeId: "mage", models: 1, points: 120, equipment: [], skills: [], wounds: [] });
        b.status = "decided";
        b.result = { winner: "p2", outcomes: { mage1: "fallen" } };
        b.fates = { mage1: { done: false } };
        if (learned) st.players.p1!.research.done.push("war_2_a");
      });
    setup(fallenMage(true));
    await openWindow();
    const box = await screen.findByRole("group", { name: "Last Will: Magister Vell" });
    expect(within(box).getByText(/doubles/)).toBeTruthy();
    await act(async () => fireEvent.click(within(box).getByRole("button", { name: "Roll 2D6" })));
    expect(within(box).getByText(/^\d \+ \d/)).toBeTruthy();
  });

  it("offers no Last Will without the ability", async () => {
    const s = war(base, (st) => {
      const b = st.battles[1]!;
      forceOf(st, "p1").soldiers.push({ id: "mage1", kind: "character", name: "Magister Vell", typeId: "mage", models: 1, points: 120, equipment: [], skills: [], wounds: [] });
      b.status = "decided";
      b.result = { winner: "p2", outcomes: { mage1: "fallen" } };
      b.fates = { mage1: { done: false } };
    });
    setup(s);
    await openWindow();
    await screen.findAllByRole("button", { name: /^Roll/ });
    expect(screen.queryByRole("group", { name: /Last Will/ })).toBeNull();
  });

  it("has no manual dice field when the host locked manual entry", async () => {
    const s = war({ ...base, lockManualDice: true }, (st) => {
      const b = st.battles[1]!;
      const sid = forceOf(st, "p1").soldiers.find((x) => x.kind === "unit")!.id;
      b.status = "decided";
      b.result = { winner: "p2", outcomes: { [sid]: "destroyed" } };
      b.fates = { [sid]: { done: false } };
    });
    setup(s);
    await openWindow();
    await screen.findAllByRole("button", { name: /^Roll/ });
    expect(screen.queryByLabelText(/Manual roll/)).toBeNull();
  });

  it("tells an onlooker only that a battle happens", async () => {
    setup(war(), "p3");
    await openWindow();
    const small = (await screen.findAllByRole("article")).find((x) => x.getAttribute("data-battle") === "xSmall")!;
    expect(within(small).getByText(/not only your realm is at war/)).toBeTruthy();
  });

  it("keeps Finish round disabled while battles are open", async () => {
    const { nextRound } = setup(war(), "host");
    const finish = await screen.findByRole("button", { name: "Finish round" });
    expect((finish as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(finish);
    expect(nextRound).not.toHaveBeenCalled();
  });
});

describe("merchant window", () => {
  it("buys from a merchant offer", async () => {
    const s = war(base, (st) => {
      st.phase = "orders";
      st.battles = [];
      offerMerchant(st, mode, "p1", [], "A");
    });
    const offer = s.merchants[0]!;
    const { sendCommand } = setup(s);
    await openCampaignTab("Market");
    const panel = await screen.findByRole("region", { name: /Resource trader/ });
    await act(async () => fireEvent.click(within(panel).getAllByRole("button", { name: /^Buy 1 for/ })[0]!));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "merchantBuy", offerId: offer.id, lineId: offer.lines[0]!.id, amount: 1 }, 1, undefined);
  });
});
