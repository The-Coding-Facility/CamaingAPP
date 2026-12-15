import { beforeAll, describe, expect, it } from "vitest";
import { loadBundledModes } from "../src/backend/bundled-modes.js";
import { effectLines } from "../src/campaign/economy-text.js";
import { i18n, initI18n } from "../src/i18n/index.js";

beforeAll(() => {
  initI18n("en");
});

describe("building effects in words (0.10.1)", () => {
  const mode = loadBundledModes().starfall!;
  const lines = (lang: "en" | "de", effect: Record<string, unknown>) => effectLines(mode, (x) => (x ? x[lang] : ""), i18n.getFixedT(lang), effect as never);

  it("words the spaceport and the other Starfall effects in English", () => {
    expect(lines("en", mode.buildings.spaceport!.effect)).toEqual(["Moves starting here cost 1 AP less (at least 1).", "Food ships can be built here.", "At most one per field."]);
    expect(lines("en", { cargoBonus: 25, shipCostPct: -40, morale: 2, tacticalAdvantageDefender: 1, recruitment: true })).toEqual([
      "Every food ship of the realm carries 25 more food.",
      "Food ships built here: -40 % cost.",
      "+2 morale for the realm.",
      "+1 tactical advantage for defenders here.",
      "Armies can be recruited here.",
    ]);
  });

  it("and in German", () => {
    expect(lines("de", mode.buildings.spaceport!.effect)).toEqual(["Bewegungen, die hier beginnen, kosten 1 AP weniger (mindestens 1).", "Hier können Nahrungsschiffe gebaut werden.", "Höchstens eines pro Feld."]);
  });
});
