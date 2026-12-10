import { act, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { GameState } from "@warforge/engine";
import { useSettings } from "../src/state/settings.js";
import { openCampaignTab, realmState, renderCampaign } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const castle = (level: string) => (s: GameState) => {
  for (const f of Object.values(s.fields)) for (const b of f.buildings) if (b.typeId === "capital" && f.ownerId === "p1") b.level = level;
  s.players.p1!.resources.research_points = 2000;
};
const path = () => screen.getByRole("region", { name: "Choose your path" });

describe("research path", () => {
  it("offers the three paths as one final decision", async () => {
    const { sendCommand } = renderCampaign(realmState(castle("great_castle")));
    await openCampaignTab("Research");
    const cards = within(await screen.findByRole("region", { name: "Choose your path" })).getAllByRole("article");
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual(["Art of War", "Economic Miracle", "Union Power"]);
    await act(async () => fireEvent.click(within(cards[0]!).getByRole("button", { name: "Choose Art of War" })));
    const confirm = await screen.findByRole("dialog", { name: "Choose your path" });
    expect(within(confirm).getByText(/final/)).toBeTruthy();
    expect(sendCommand).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(within(confirm).getByRole("button", { name: "Choose" })));
    expect(sendCommand).toHaveBeenCalledWith("c1", { type: "research", nodeId: "f3_w" }, 1, undefined);
  });

  it("marks the other two paths and their chapters as not chosen", async () => {
    renderCampaign(realmState((s) => {
      castle("great_castle")(s);
      s.players.p1!.research.done.push("f3_x");
    }));
    await openCampaignTab("Research");
    await screen.findByRole("region", { name: "Choose your path" });
    expect(within(within(path()).getByRole("article", { name: "Economic Miracle" })).getByText("Your path")).toBeTruthy();
    expect(within(within(path()).getByRole("article", { name: "Art of War" })).getByText("Not chosen")).toBeTruthy();
    expect(within(path()).queryByRole("button", { name: /Choose/ })).toBeNull();
    const war = screen.getByRole("region", { name: "Art of War I" });
    expect(within(war).getByText(/Not chosen/)).toBeTruthy();
    expect(within(war).queryByRole("listitem")).toBeNull();
    // Foundations stay open.
    expect(screen.getByRole("listitem", { name: "Farm" })).toBeTruthy();
  });

  it("says which capital the decision needs while it is out of reach", async () => {
    renderCampaign(realmState(castle("fortified_city")));
    await openCampaignTab("Research");
    await screen.findByRole("region", { name: "Choose your path" });
    expect(within(path()).queryByRole("button", { name: /Choose/ })).toBeNull();
    expect(within(path()).getByText(/Great Castle/)).toBeTruthy();
  });
});
