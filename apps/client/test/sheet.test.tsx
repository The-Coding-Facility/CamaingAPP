import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sheet } from "../src/components/Sheet.js";
import { renderApp } from "./render.js";

describe("sheet", () => {
  it("opens on top of the whole screen, not inside an animated page", async () => {
    renderApp(
      <div data-testid="page" style={{ transform: "translateX(0)", height: 3000 }}>
        <Sheet open title="Build" onClose={() => undefined}>
          <p>Farm</p>
        </Sheet>
      </div>,
    );
    const dialog = await screen.findByRole("dialog", { name: "Build" });
    expect(screen.getByTestId("page").contains(dialog)).toBe(false);
    expect(dialog.closest("[data-wf-overlay]")!.parentElement).toBe(document.body);
  });
});
