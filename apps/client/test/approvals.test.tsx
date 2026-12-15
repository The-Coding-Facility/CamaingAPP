import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { applyCommand, recruitmentSites, type GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { click, crownsMode, openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "fantasy", reduceMotion: true, tutorials: "off" }));

const mode = crownsMode();
const squad = { kind: "unit" as const, name: "Iron Fists", typeId: "infantry", models: 10, points: 1, equipment: [], skills: [] };
/** A campaign with purchase approval (deputy: Brand) in which Anna recruited a squad for 1 gold. */
function pending(deputy: string | null = "p2"): GameState {
  const s = realmState((g) => {
    g.settings = { ...g.settings, purchaseApproval: { enabled: true, deputy } };
    g.players.p1!.resources.gold = 2000;
  });
  const site = recruitmentSites(s, mode, "p1")[0]!;
  return applyCommand(s, mode, "p1", { type: "recruit", fieldId: site.fieldId, siteId: site.siteId, soldier: squad }).state;
}

describe("purchase approval on screen (0.12.0)", () => {
  it("lets the host approve, reject or correct a purchase", async () => {
    const { sendHostCommand } = renderCampaign(pending(), "host");
    await openCampaignTab("Overview");
    const card = screen.getByRole("region", { name: "Purchases to approve" });
    const row = within(card).getByRole("group", { name: /Anna · Iron Fists/ });
    expect(within(row).getByText(/Recruit · .*10 models · 1 gold/)).toBeTruthy();
    await click(within(row).getByRole("button", { name: "Approve" }));
    expect(sendHostCommand).toHaveBeenLastCalledWith("c1", { type: "decideApproval", requestId: expect.any(String), decision: "approve" }, expect.anything());
    fireEvent.change(within(row).getByLabelText("Correct price"), { target: { value: "450" } });
    await click(within(row).getByRole("button", { name: "Set price" }));
    expect(sendHostCommand).toHaveBeenLastCalledWith("c1", { type: "decideApproval", requestId: expect.any(String), decision: "correct", price: 450 }, expect.anything());
    await click(within(row).getByRole("button", { name: "Reject" }));
    expect(sendHostCommand).toHaveBeenLastCalledWith("c1", { type: "decideApproval", requestId: expect.any(String), decision: "reject" }, expect.anything());
  });

  it("lets the deputy decide with a player command", async () => {
    const { sendCommand } = renderCampaign(pending(), "p2");
    await openCampaignTab("Overview");
    const row = within(screen.getByRole("region", { name: "Purchases to approve" })).getByRole("group", { name: /Anna · Iron Fists/ });
    await click(within(row).getByRole("button", { name: "Approve" }));
    expect(sendCommand).toHaveBeenLastCalledWith("c1", { type: "decideApproval", requestId: expect.any(String), decision: "approve" }, expect.anything(), undefined);
  });

  it("tells the buyer it waits, and keeps Ready off until then", async () => {
    renderCampaign(pending(), "p1");
    await openCampaignTab("Overview");
    const row = within(screen.getByRole("region", { name: "Purchases to approve" })).getByRole("group", { name: /Anna · Iron Fists/ });
    expect(within(row).getByText("Waiting for approval")).toBeTruthy();
    expect(within(row).queryByRole("button", { name: "Approve" })).toBeNull();
    const ready = screen.getByRole("button", { name: "Ready" }) as HTMLButtonElement;
    expect(ready.disabled).toBe(true);
    expect(ready.title).toBe("A purchase still waits for approval");
  });

  it("shows nothing to a player who neither waits nor decides", async () => {
    renderCampaign(pending("p1"), "p2");
    await openCampaignTab("Overview");
    expect(screen.queryByRole("region", { name: "Purchases to approve" })).toBeNull();
  });

  it("upgrades a soldier: more points and equipment, paid in gold", async () => {
    const s = realmState((g) => {
      const home = g.fieldOrder.find((id) => g.fields[id]!.ownerId === "p1")!;
      g.forces.fx = { id: "fx", ownerId: "p1", name: "Guard", fieldId: home, soldiers: [{ id: "sx", kind: "unit", name: "Guards", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [], wounds: [] }], plannedPath: [], movesThisRound: 0, supply: {} };
    });
    const force = s.forces.fx!;
    const soldier = force.soldiers[0]!;
    const { sendCommand } = renderCampaign(s, "p1");
    await openCampaignTab("Armies");
    await click(screen.getByRole("button", { name: `Upgrade ${soldier.name}` }));
    const sheet = await screen.findByRole("dialog", { name: `Upgrade ${soldier.name}` });
    fireEvent.change(within(sheet).getByLabelText("Extra points"), { target: { value: "40" } });
    fireEvent.change(within(sheet).getByLabelText("New equipment"), { target: { value: "Banner" } });
    await click(within(sheet).getByRole("button", { name: "Add" }));
    await click(within(sheet).getByRole("button", { name: "Upgrade for 40 gold" }));
    expect(sendCommand).toHaveBeenLastCalledWith("c1", { type: "upgradeSoldier", forceId: force.id, soldierId: soldier.id, points: 40, equipment: [{ name: "Banner", description: "" }] }, expect.anything(), undefined);
  });

  it("lets the host switch approval and choose the deputy during the campaign", async () => {
    const { sendHostCommand } = renderCampaign(realmState(), "host");
    await openCampaignTab("Settings");
    await act(async () => fireEvent.click(screen.getByRole("switch", { name: /Host approves purchases/ })));
    expect(sendHostCommand).toHaveBeenLastCalledWith("c1", { type: "updateSettings", patch: { purchaseApproval: { enabled: true, deputy: null } } }, expect.anything());
  });
});
