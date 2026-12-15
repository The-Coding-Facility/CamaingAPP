import { act, fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { FieldManual } from "../src/screens/FieldManual.js";
import { MainMenu } from "../src/screens/MainMenu.js";
import { useSettings } from "../src/state/settings.js";
import { fakeBackend, renderApp } from "./render.js";

const user = { id: "u1", email: "anna@example.com", displayName: "Anna", role: "user" as const };
beforeEach(() => useSettings.setState({ language: "en", theme: "scifi", reduceMotion: true, tutorials: "off" }));

const app = () =>
  renderApp(
    <Routes>
      <Route path="/" element={<MainMenu />} />
      <Route path="/manual" element={<FieldManual />} />
    </Routes>,
    { backend: fakeBackend(user) },
  );

describe("field manual", () => {
  it("opens from the menu and searches the handbook", async () => {
    app();
    await act(async () => fireEvent.click(await screen.findByRole("link", { name: /Field Manual/ })));
    expect(await screen.findByRole("heading", { name: "Field Manual" })).toBeTruthy();
    await act(async () => fireEvent.change(screen.getByRole("searchbox", { name: "Search the handbook" }), { target: { value: "harvest" } }));
    const list = screen.getByRole("list", { name: "Handbook" });
    const questions = within(list).getAllByRole("button").map((b) => b.textContent);
    expect(questions.length).toBeGreaterThan(0);
    expect(within(list).queryByText("How do I claim a field?")).toBeNull();
    await act(async () => fireEvent.click(within(list).getByRole("button", { name: "When do I get resources?" })));
    expect(within(list).getByText(/Farms harvest by season/)).toBeTruthy();
  });

  it("shows the roadmap as a pin board and the update notes newest first", async () => {
    renderApp(<FieldManual />, { backend: fakeBackend(user) });
    await act(async () => fireEvent.click(await screen.findByRole("tab", { name: "Roadmap" })));
    const done = screen.getByRole("region", { name: "Done" });
    expect(within(done).getByText("Foundation")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Planned" })).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Update notes" })));
    const notes = screen.getAllByRole("article");
    expect(within(notes[0]!).getByText("0.10.1")).toBeTruthy();
  });

  it("leaves roadmap items without a target out of the timeline (0.10.0)", async () => {
    const { DEFAULT_CONTENT } = await import("@warforge/shared");
    const roadmap = [...DEFAULT_CONTENT.roadmap, { id: "someday", order: 99, status: "idea" as const, target: "", title: { en: "Someday", de: "Irgendwann" }, text: { en: "Later.", de: "Später." } }];
    renderApp(<FieldManual />, { backend: fakeBackend(user, { getContent: async () => ({ ...DEFAULT_CONTENT, roadmap, versionText: null, announcements: [] }) as never }) });
    await act(async () => fireEvent.click(await screen.findByRole("tab", { name: "Roadmap" })));
    expect(within(screen.getByRole("region", { name: "Ideas" })).getByText("Someday")).toBeTruthy();
    const timeline = screen.getByRole("region", { name: "Timeline" });
    expect(within(timeline).queryByText(/Someday/)).toBeNull();
    expect(within(timeline).getAllByRole("listitem").every((li) => li.textContent!.trim().length > 0)).toBe(true);
  });

  it("speaks German", async () => {
    useSettings.setState({ language: "de" });
    renderApp(<FieldManual />, { backend: fakeBackend(user) });
    expect(await screen.findByRole("heading", { name: "Feldhandbuch" })).toBeTruthy();
    expect(await screen.findByText("Wie läuft eine Runde ab?")).toBeTruthy();
  });
});
