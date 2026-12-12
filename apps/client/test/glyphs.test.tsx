import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { BuildingSign, Glyph, GLYPHS } from "../src/map/glyphs.js";
import { useSettings } from "../src/state/settings.js";
import { crownsMode } from "./campaign-harness.js";

beforeEach(() => useSettings.setState({ language: "en", reduceMotion: true, tutorials: "off" }));

const svg = (el: React.ReactElement) => render(<svg>{el}</svg>).container;

describe("building signs (0.9.0)", () => {
  it("has a drawing for every sign the shipped buildings use", () => {
    const mode = crownsMode();
    for (const [id, b] of Object.entries(mode.buildings)) {
      expect(GLYPHS[b.icon ?? ""], id).toBeTruthy();
      for (const [xid, x] of Object.entries(b.extensions)) expect(GLYPHS[x.icon ?? ""], `${id}/${xid}`).toBeTruthy();
    }
  });

  it("draws a glyph as a decorative picture", () => {
    const c = render(<Glyph name="hammer" size={20} />).container;
    const el = c.querySelector('[data-glyph="hammer"]')!;
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.getAttribute("width")).toBe("20");
  });

  it("shows the building's own sign and an extension's sign", () => {
    const mode = crownsMode();
    expect(svg(<BuildingSign mode={mode} typeId="farm" />).querySelector(`[data-glyph="${mode.buildings.farm!.icon}"]`)).toBeTruthy();
    expect(svg(<BuildingSign mode={mode} typeId="farm" extensionId="windmill" />).querySelector(`[data-glyph="${mode.buildings.farm!.extensions.windmill!.icon}"]`)).toBeTruthy();
  });

  it("falls back to the first letter of the name for an unknown sign", () => {
    const mode = structuredClone(crownsMode());
    mode.buildings.farm!.icon = "no_such_sign";
    delete mode.buildings.farm!.extensions.orchard!.icon;
    const c = svg(<BuildingSign mode={mode} typeId="farm" />);
    expect(c.querySelector("[data-glyph]")).toBeNull();
    expect(c.querySelector("text")!.textContent).toBe("F");
    useSettings.setState({ language: "de" });
    expect(svg(<BuildingSign mode={mode} typeId="farm" extensionId="orchard" />).querySelector("text")!.textContent).toBe("O");
    expect(svg(<BuildingSign mode={mode} typeId="unknown_building" />).querySelector("text")!.textContent).toBe("?");
  });
});
