import { act, fireEvent, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { TabBar, type TabId } from "../src/campaign/TabBar.js";
import { useSettings } from "../src/state/settings.js";
import { renderApp } from "./render.js";

const ALL: TabId[] = ["overview", "events", "logs", "atlas", "armies", "economy", "research", "abilities", "market", "edicts", "diplomacy", "messages", "calendar", "quests", "players", "settings"];

function Harness({ tabs = ALL, start = "atlas" as TabId }: { tabs?: TabId[]; start?: TabId }) {
  const [current, setCurrent] = useState<TabId>(start);
  return (
    <>
      <TabBar tabs={tabs} current={current} onChange={setCurrent} />
      <output aria-label="current">{current}</output>
      <button type="button" onClick={() => setCurrent("events")}>
        jump
      </button>
    </>
  );
}
const click = async (el: HTMLElement) => act(async () => fireEvent.click(el));
const groups = () => screen.getByRole("tablist", { name: "Sections" });
const current = () => screen.getByLabelText("current").textContent;

beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

describe("campaign menu in groups", () => {
  it("shows five groups and the campaign button", () => {
    renderApp(<Harness />);
    expect(within(groups()).getAllByRole("tab").map((x) => x.textContent)).toEqual(["Situation", "Map", "Army", "Realm", "Court", ""]);
    expect(within(groups()).getByRole("tab", { name: "Campaign" })).toBeTruthy();
    expect(within(groups()).getByRole("tab", { name: "Map" }).getAttribute("aria-selected")).toBe("true");
    // A group with one page needs no second row.
    expect(screen.queryByRole("tablist", { name: "Map" })).toBeNull();
  });

  it("starts each group's row fresh, so it is not scrolled to where the last group's row was", async () => {
    renderApp(<Harness start="quests" />);
    const court = screen.getByRole("tablist", { name: "Court" });
    await click(within(groups()).getByRole("tab", { name: "Realm" }));
    const realm = screen.getByRole("tablist", { name: "Realm" });
    expect(realm).not.toBe(court);
  });

  it("opens a group's pages below it", async () => {
    renderApp(<Harness />);
    await click(within(groups()).getByRole("tab", { name: "Realm" }));
    const realm = screen.getByRole("tablist", { name: "Realm" });
    expect(within(realm).getAllByRole("tab").map((x) => x.textContent)).toEqual(["Economy", "Research", "Abilities", "Market", "Edicts"]);
    expect(current()).toBe("economy");
    await click(within(realm).getByRole("tab", { name: "Market" }));
    expect(current()).toBe("market");
  });

  it("remembers the last page of each group", async () => {
    renderApp(<Harness />);
    await click(within(groups()).getByRole("tab", { name: "Realm" }));
    await click(within(screen.getByRole("tablist", { name: "Realm" })).getByRole("tab", { name: "Market" }));
    await click(within(groups()).getByRole("tab", { name: "Map" }));
    expect(current()).toBe("atlas");
    await click(within(groups()).getByRole("tab", { name: "Realm" }));
    expect(current()).toBe("market");
  });

  it("follows a jump from elsewhere (a notification) to the right group", async () => {
    renderApp(<Harness />);
    await click(screen.getByRole("button", { name: "jump" }));
    expect(within(groups()).getByRole("tab", { name: "Situation" }).getAttribute("aria-selected")).toBe("true");
    expect(within(screen.getByRole("tablist", { name: "Situation" })).getByRole("tab", { name: "Events" }).getAttribute("aria-selected")).toBe("true");
  });

  it("keeps players and settings behind the campaign button", async () => {
    renderApp(<Harness />);
    await click(within(groups()).getByRole("tab", { name: "Campaign" }));
    expect(within(screen.getByRole("tablist", { name: "Campaign" })).getAllByRole("tab").map((x) => x.textContent)).toEqual(["Players", "Settings"]);
  });

  it("hides groups without pages and shows a plain bar before the start", () => {
    renderApp(<Harness tabs={["players", "settings"]} start="players" />);
    expect(screen.queryByRole("tablist", { name: "Sections" })).toBeNull();
    expect(screen.getAllByRole("tab").map((x) => x.textContent)).toEqual(["Players", "Settings"]);
  });
});
