import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary, projectFor, type GameState } from "@warforge/engine";
import type { ModeSummary } from "@warforge/shared";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { FieldSheet } from "../src/map/FieldSheet.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const mode = crownsMode();
let summary: ModeSummary;
beforeAll(() => {
  summary = modeSummary(loadBundledModes()["crowns-and-blades"]!);
});
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

/** Two free fields next to Anna's capital (in sight): one with a neutral army, one with a base. */
function withNeutrals(prepare?: (s: GameState, army: string, base: string) => void): { s: GameState; army: string; base: string } {
  const s = realmState();
  const cap = Object.values(s.fields).find((f) => f.ownerId === "p1" && f.buildings.some((b) => b.typeId === "capital"))!;
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([dq, dr]) => Object.values(s.fields).find((f) => f.q === cap.q + dq! && f.r === cap.r + dr!));
  const [army, base] = near.filter((f) => f && f.ownerId === null && mode.terrain[f.terrain]!.passable).map((f) => f!.id) as [string, string];
  s.settings = { ...s.settings, neutrals: { enabled: true, chancePct: 25 } };
  s.neutrals = { bases: [{ id: "nb1", fieldId: base }], armies: [{ id: "na1", fieldId: army, points: 300 }] };
  prepare?.(s, army, base);
  return { s, army, base };
}

describe("neutral armies and bases in the wizard (0.12.0)", () => {
  it("are switched on with a chance on the map step", async () => {
    const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [summary], createCampaign: create }) });
    await screen.findByText("Crowns and Blades");
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Siege" } });
    for (let i = 1; i < 5; i++) await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    expect(screen.queryByLabelText("Chance per round (%)")).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("switch", { name: /^Neutral armies and bases/ })));
    fireEvent.change(screen.getByLabelText("Chance per round (%)"), { target: { value: "40" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create campaign" })));
    expect(create.mock.calls[0]![0].settings.neutrals).toEqual({ enabled: true, chancePct: 40 });
  });
});

describe("neutral armies and bases in a campaign (0.12.0)", () => {
  it("are named in the field sheet, and the army's field yields nothing", () => {
    const { s, army, base } = withNeutrals();
    const view = projectFor(s, mode, "p1");
    const field = view.fields.find((f) => f.id === army)!;
    renderApp(<FieldSheet field={field} view={view} mode={mode} activeForce={null} canAct busy={false} error={null} onCommand={vi.fn()} />);
    const sheet = screen.getByRole("region", { name: /./ });
    expect(within(sheet).getByText("Neutral army · 300 points")).toBeTruthy();
    expect(within(sheet).getByText("Produces nothing")).toBeTruthy();
    const other = view.fields.find((f) => f.id === base)!;
    renderApp(<FieldSheet field={other} view={view} mode={mode} activeForce={null} canAct busy={false} error={null} onCommand={vi.fn()} />);
    expect(screen.getByText(`Neutral base · ${mode.battle.neutrals.basePoints} points`)).toBeTruthy();
  });

  it("are drawn on the map", async () => {
    const { s } = withNeutrals();
    renderCampaign(s, "p1");
    await openCampaignTab("Atlas");
    expect(document.querySelectorAll('[data-testid="neutral-army"]').length).toBe(1);
    expect(document.querySelectorAll('[data-testid="neutral-base"]').length).toBe(1);
  });

  it("show as the neutral side of a battle", async () => {
    const { s, army } = withNeutrals((st, a) => {
      const f = (st.forces.fx = { id: "fx", ownerId: "p1", name: "Vanguard", fieldId: a, soldiers: [{ id: "s1", kind: "unit", name: "Blades", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} });
      st.phase = "intermission";
      st.neutrals!.armies = [];
      st.battles = [{ id: "xN", round: st.round, fieldId: a, reports: {}, fates: {}, status: "open", neutral: { kind: "army", id: "na9" },
        sides: [{ playerId: "p1", role: "defender", forceIds: [f.id], from: {}, points: 100 }, { playerId: "neutral", role: "attacker", forceIds: [], from: {}, points: 300 }] }];
    });
    expect(army).toBeTruthy();
    renderCampaign(s, "p1");
    await act(async () => fireEvent.click(await screen.findByRole("button", { name: /^Battles/ })));
    const dialog = await screen.findByRole("dialog", { name: "Battles" });
    expect(within(dialog).getByRole("radio", { name: "Neutral army" })).toBeTruthy();
  });
});
