import { describe, expect, it } from "vitest";
import { resolveTheme } from "../src/theme/resolve.js";

describe("resolveTheme", () => {
  it("lets a campaign theme override the player's choice", () => {
    expect(resolveTheme("fantasy", "scifi")).toBe("scifi");
    expect(resolveTheme("scifi", "fantasy")).toBe("fantasy");
  });
  it("keeps the player's choice when the campaign leaves it to players", () => {
    expect(resolveTheme("scifi", "player")).toBe("scifi");
  });
  it("uses the player's choice outside a campaign", () => {
    expect(resolveTheme("fantasy")).toBe("fantasy");
  });
});
