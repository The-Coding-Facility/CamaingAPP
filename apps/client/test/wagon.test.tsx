import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary, projectFor, type GameState } from "@warforge/engine";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { AtlasTab } from "../src/campaign/AtlasTab.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";
import { galaxyState, starfallMode } from "./starfall-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };

async function wizardStart(modeId: "crowns-and-blades" | "starfall") {
  const summary = modeSummary(loadBundledModes()[modeId]!);
  renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [summary] }) });
  await screen.findByText(summary.name.en);
  fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Long road" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
  return screen.getByLabelText("Start") as HTMLSelectElement;
}
const wagonOf = (s: GameState) => Object.values(s.forces).find((f) => f.ownerId === "p1" && f.kind === "wagon")!;

describe("the wagon start on screen (0.10.0)", () => {
  it("is offered in the wizard with the mode's own words", async () => {
    const select = await wizardStart("crowns-and-blades");
    const option = within(select).getByRole("option", { name: "Wagon (+50 % Gold)" }) as HTMLOptionElement;
    expect(option.disabled).toBe(false);
    fireEvent.change(select, { target: { value: "wagon" } });
    expect(select.value).toBe("wagon");
  });

  it("names the colony ship in Starfall", async () => {
    const select = await wizardStart("starfall");
    expect((within(select).getByRole("option", { name: "Colony ship (+50 % Credits)" }) as HTMLOptionElement).disabled).toBe(false);
  });

  it("lets the colony ship found the capital where it stands, and says when it founds itself", async () => {
    const s = galaxyState(undefined, { startVariant: "wagon" });
    const ship = wagonOf(s);
    const onCommand = vi.fn();
    const mode = starfallMode();
    renderApp(<AtlasTab view={projectFor(s, mode, "p1")} mode={mode} canAct busy={false} error={null} onCommand={onCommand} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${ship.fieldId} `) })));
    expect(screen.getByText("Colony ship")).toBeTruthy();
    expect(screen.getByText("Founds itself in 2 rounds")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Found the capital here" })));
    expect(onCommand).toHaveBeenCalledWith({ type: "foundCapital", forceId: ship.id });
  });

  it("does not offer founding where it is not possible", async () => {
    const s = galaxyState((st) => {
      const ship = wagonOf(st);
      st.fields[ship.fieldId]!.ownerId = "p2";
    }, { startVariant: "wagon" });
    const mode = starfallMode();
    renderApp(<AtlasTab view={projectFor(s, mode, "p1")} mode={mode} canAct busy={false} error={null} onCommand={vi.fn()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Planet ${wagonOf(s).fieldId} `) })));
    expect((screen.getByRole("button", { name: "Found the capital here" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/only on free land/)).toBeTruthy();
  });
});
