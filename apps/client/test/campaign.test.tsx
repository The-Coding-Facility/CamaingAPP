import { act, fireEvent, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, distance, moveCost, projectFor, type GameState, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail, CampaignSettings } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { CampaignScreen } from "../src/campaign/CampaignScreen.js";
import { useSettings } from "../src/state/settings.js";
import { armed, fakeBackend, renderApp } from "./render.js";

const settings: CampaignSettings = {
  playerCount: 2, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: true, randomSpawn: false, teams: false,
  advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false, dominationPct: 60, roundLimit: 36, inactiveHost: false, merchantThreshold: 800, campaignTheme: "player", startVariant: "castle",
  victory: "host", mapKey: "MAP-20000-00GS2-HWYAE-G4M88", labels: {},
};

let mode: ModeData;
let state: GameState;
beforeAll(() => {
  mode = armed(loadBundledModes()["crowns-and-blades"]!);
  state = createGame({ mode, settings, players: [{ id: "p1", name: "Anna", factionId: "humans_1", color: "#e8545b" }, { id: "p2", name: "Brand", factionId: "orcs", color: "#5b8fd1" }] });
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));

function detail(over: Partial<CampaignDetail>): CampaignDetail {
  return { id: "c1", name: "Siege of the Ashen Vale", modeId: "crowns-and-blades", status: "active", round: 1, playerCount: 2, joinedCount: 2, isHost: false, createdAt: "", settings, members: [], myPlayerId: "p1", ...over };
}

function setup(as: "p1" | "host", s: GameState = state) {
  const view: PlayerView = projectFor(s, mode, as);
  const sendCommand = vi.fn(async () => view);
  const nextRound = vi.fn(async () => undefined);
  const backend = fakeBackend(
    { id: "u1", email: "a@b.c", displayName: "Anna", role: "user" },
    {
      getCampaign: async () => detail(as === "host" ? { isHost: true, myPlayerId: null } : {}),
      getView: async () => view,
      getModeData: async () => mode,
      sendCommand,
      nextRound,
    },
  );
  renderApp(<CampaignScreen id="c1" />, { backend });
  return { view, sendCommand, nextRound };
}

describe("campaign screen", () => {
  it("plans a move to a neighbouring field with the current round", async () => {
    const { view, sendCommand } = setup("p1");
    const force = view.forces.find((f) => f.ownerId === "p1")!;
    const here = state.fields[force.fieldId]!;
    const target = Object.values(state.fields).find(
      (f) => distance(f, here) === 1 && mode.terrain[f.terrain]!.passable && moveCost(state, mode, state.forces[force.id]!, here.id, f.id) === 1,
    )!;
    await screen.findByRole("button", { name: "Ready" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Field ${target.q},${target.r} `) })));
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: "Move here (1 AP)" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "planMove", forceId: force.id, to: target.id }, 1, undefined);
  });

  it("previews a free step while Rally is active (0.10.0)", async () => {
    const s = structuredClone(state);
    s.players.p1!.effects.push({ source: "rally", mods: { extraMove: 1 }, fromRound: 1, untilRound: 1 });
    const { view } = setup("p1", s);
    const force = view.forces.find((f) => f.ownerId === "p1")!;
    const here = s.fields[force.fieldId]!;
    const target = Object.values(s.fields).find((f) => distance(f, here) === 1 && mode.terrain[f.terrain]!.passable)!;
    await screen.findByRole("button", { name: "Ready" });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Field ${target.q},${target.r} `) })));
    expect(await screen.findByRole("button", { name: "Move here (0 AP)" })).toBeTruthy();
  });

  it("shows Next round to the host and Ready to players", async () => {
    setup("host");
    expect(await screen.findByRole("button", { name: "Next round" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ready" })).toBeNull();
  });
});
