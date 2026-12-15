import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { modeSummary } from "@warforge/engine";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { loadBundledModes, modesFromFolders } from "../src/backend/bundled-modes.js";
import type { CreateCampaignInput } from "../src/backend/types.js";
import { CreateWizard } from "../src/screens/CreateWizard/index.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true }));
const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
const folder = (name: string) => Object.fromEntries(readdirSync(join(import.meta.dirname, "../../../modes", name)).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(import.meta.dirname, "../../../modes", name, f), "utf8")]));

describe("mode versions in the app (0.12.0)", () => {
  it("loads archived versions from versions/<version>/ as <id>@<version>", () => {
    const latest = folder("crowns-and-blades");
    const old = { ...latest, "mode.yaml": latest["mode.yaml"]!.replace(/^version: .*$/m, 'version: "0.0.9"') };
    const modes = modesFromFolders({ "crowns-and-blades": latest, "crowns-and-blades/versions/0.0.9": old, "crowns-and-blades/versions/0.0.8": old });
    expect(Object.keys(modes).sort()).toEqual(["crowns-and-blades", "crowns-and-blades@0.0.9"]);
    expect(modes["crowns-and-blades@0.0.9"]!.meta.version).toBe("0.0.9");
  });

  it("offers the versions of a mode in the wizard and starts the chosen one", async () => {
    const latest = loadBundledModes()["crowns-and-blades"]!;
    const old = structuredClone(latest);
    old.meta.version = "0.0.9";
    const create = vi.fn(async (i: CreateCampaignInput) => ({ id: "c1", name: i.name, modeId: i.modeId, status: "setup" as const, round: 0, playerCount: 4, joinedCount: 0, isHost: true, createdAt: "" }));
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(latest), modeSummary(old, "crowns-and-blades@0.0.9")], createCampaign: create }) });
    await screen.findByText("Crowns and Blades");
    expect(screen.getAllByRole("radio", { name: /Crowns and Blades/ })).toHaveLength(1);
    const version = screen.getByLabelText("Version") as HTMLSelectElement;
    expect([...version.options].map((o) => o.textContent)).toEqual([`v${latest.meta.version} (newest)`, "v0.0.9"]);
    await act(async () => fireEvent.change(version, { target: { value: "crowns-and-blades@0.0.9" } }));
    fireEvent.change(screen.getByLabelText("Campaign name"), { target: { value: "Old Rules" } });
    for (let i = 1; i < 5; i++) await act(async () => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create campaign" })));
    expect(create.mock.calls[0]![0].modeId).toBe("crowns-and-blades@0.0.9");
  });

  it("shows no version choice for a mode with one version", async () => {
    renderApp(<CreateWizard />, { backend: fakeBackend(user, { listModes: async () => [modeSummary(loadBundledModes()["crowns-and-blades"]!)] }) });
    await screen.findByText("Crowns and Blades");
    expect(screen.queryByLabelText("Version")).toBeNull();
  });
});
