import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectFor, type GameEvent, type GameState } from "@warforge/engine";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { BattleWindow } from "../src/campaign/BattleWindow.js";
import { eventText } from "../src/campaign/event-text.js";
import { OverviewTab } from "../src/campaign/OverviewTab.js";
import { i18n } from "../src/i18n/index.js";
import { useSettings } from "../src/state/settings.js";
import { renderApp } from "./render.js";
import { capitalField, galaxyState, starfallMode } from "./starfall-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

async function openPlanet(s: GameState, fieldId: string, onCommand = vi.fn()) {
  const mode = starfallMode();
  renderApp(<AtlasTab view={projectFor(s, mode, "p1")} mode={mode} canAct busy={false} error={null} onCommand={onCommand} />);
  await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${fieldId} `) })));
  const ops = screen.getByRole("region", { name: "Operations" });
  expect(within(ops).queryByRole("group")).toBeNull();
  await act(async () => fireEvent.click(within(ops).getByRole("button", { name: "Operations (8)" })));
  return { onCommand, ops };
}

describe("operations on own planets (0.10.0)", () => {
  it("lists the operations with their costs and starts one", async () => {
    const s = galaxyState();
    const home = capitalField(s, "p1");
    const { onCommand, ops } = await openPlanet(s, home.id);
    const row = within(ops).getByRole("group", { name: "Propaganda broadcast" });
    expect(within(row).getByText(/1 AP · 100 Credits/)).toBeTruthy();
    expect(within(row).getByText(/1 round/)).toBeTruthy();
    expect(within(within(ops).getByRole("group", { name: "Terraforming" })).getByText("That needs research first.")).toBeTruthy();
    await act(async () => fireEvent.click(within(row).getByRole("button", { name: "Start" })));
    expect(onCommand).toHaveBeenCalledWith({ type: "startOperation", fieldId: home.id, operationId: "propaganda_broadcast" });
  });

  it("shows a running operation with the rounds left", async () => {
    const s = galaxyState((st) => {
      st.operations = [{ id: "o1", playerId: "p1", fieldId: capitalField(st, "p1").id, operationId: "relic_hunt", roundsLeft: 2 }];
    });
    const { ops } = await openPlanet(s, capitalField(s, "p1").id);
    expect(within(ops).getByText("Relic hunt — done in 2 rounds")).toBeTruthy();
    expect((within(within(ops).getByRole("group", { name: "Propaganda broadcast" })).getByRole("button", { name: "Start" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows no operations on planets of others", async () => {
    const s = galaxyState();
    const mode = starfallMode();
    renderApp(<AtlasTab view={projectFor(s, mode, "host")} mode={mode} canAct={false} busy={false} error={null} onCommand={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${capitalField(s, "p2").id} `) })));
    expect(screen.queryByRole("region", { name: "Operations" })).toBeNull();
  });
});

describe("morale on screen (0.10.0)", () => {
  it("shows the realm's morale with its sources", () => {
    const s = galaxyState((st) => {
      st.players.p1!.moraleRecord = 3;
      capitalField(st, "p1").buildings.push({ id: "shrine", typeId: "relic_shrine", extensions: [] });
    });
    const mode = starfallMode();
    renderApp(<OverviewTab view={projectFor(s, mode, "p1")} mode={mode} />);
    const card = screen.getByRole("region", { name: "Morale" });
    expect(within(card).getByText("+5")).toBeTruthy();
    expect(within(card).getByText("Battle record +3 · Buildings +2")).toBeTruthy();
  });

  it("lists the morale part of the tactical advantage in the battle window", () => {
    const s = galaxyState((st) => {
      st.players.p1!.moraleRecord = 10;
      const home = capitalField(st, "p1").id;
      st.battles.push({ id: "x1", round: 1, fieldId: home, sides: [{ playerId: "p1", role: "defender", forceIds: [], from: [], points: 300 }, { playerId: "p2", role: "attacker", forceIds: [], from: [], points: 300 }], reports: {}, fates: {}, status: "open" } as unknown as GameState["battles"][number]);
    });
    const mode = starfallMode();
    renderApp(<BattleWindow open view={projectFor(s, mode, "p1")} mode={mode} busy={false} lockManualDice={false} canFight onClose={vi.fn()} onCommand={vi.fn()} onHostCommand={vi.fn()} />);
    expect(screen.getAllByText("Morale +2").length).toBeGreaterThan(0);
  });
});

describe("Starfall events (0.10.0)", () => {
  it("words founding, operations and food ships in English and German", () => {
    const s = galaxyState();
    const mode = starfallMode();
    const view = projectFor(s, mode, "p1");
    const home = capitalField(s, "p1").id;
    const ev = (kind: string, data: Record<string, unknown>): GameEvent => ({ round: 3, kind, visibleTo: ["p1"], data }) as GameEvent;
    const cases: [GameEvent, string, string][] = [
      [ev("capitalFounded", { fieldId: home, auto: true }), `Your capital was founded on Planet ${home}.`, `Deine Hauptstadt wurde auf Planet ${home} gegründet.`],
      [ev("operationStarted", { fieldId: home, operationId: "relic_hunt", rounds: 2 }), `Relic hunt started on Planet ${home}.`, `Reliquienjagd auf Planet ${home} begonnen.`],
      [ev("operationDone", { fieldId: home, operationId: "relic_hunt", success: true }), `Relic hunt on Planet ${home} succeeded.`, `Reliquienjagd auf Planet ${home} ist gelungen.`],
      [ev("operationDone", { fieldId: home, operationId: "relic_hunt", success: false }), `Relic hunt on Planet ${home} failed.`, `Reliquienjagd auf Planet ${home} ist gescheitert.`],
      [ev("operationLost", { fieldId: home, operationId: "relic_hunt" }), `Relic hunt on Planet ${home} was lost with the planet.`, `Reliquienjagd auf Planet ${home} ging mit dem Planeten verloren.`],
      [ev("shipsOrdered", { fieldId: home, count: 3 }), `3 food ships ordered on Planet ${home}.`, `3 Nahrungsschiffe auf Planet ${home} bestellt.`],
      [ev("shipsBuilt", { fieldId: home, count: 3, forceId: "f9" }), `3 food ships launched on Planet ${home}.`, `3 Nahrungsschiffe auf Planet ${home} gestartet.`],
      [ev("convoyIntercepted", { fieldId: home, forceId: "f9", owner: "p1", by: ["p2"] }), `Food ships on Planet ${home} were intercepted by Brand.`, `Nahrungsschiffe auf Planet ${home} wurden von Brand abgefangen.`],
      [ev("armyStarving", { fieldId: home, forceId: "f1" }), `An army on Planet ${home} has no food left and shrinks.`, `Eine Armee auf Planet ${home} hat keine Nahrung mehr und schrumpft.`],
    ];
    const loc = (x: { en: string; de: string } | undefined | null, lang: "en" | "de" = "en") => (x ? x[lang] : "");
    for (const [e, en, de] of cases) {
      expect(eventText(e, view, mode, (x) => loc(x, "en"), i18n.getFixedT("en"))).toBe(en);
      expect(eventText(e, view, mode, (x) => loc(x, "de"), i18n.getFixedT("de"))).toBe(de);
    }
  });
});
