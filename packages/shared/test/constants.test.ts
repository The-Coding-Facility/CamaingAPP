import { describe, expect, it } from "vitest";
import { API_PREFIX, APP_ID, APP_NAME } from "@warforge/shared";

describe("app constants", () => {
  it("names the app War-Forge", () => {
    expect(APP_NAME).toBe("War-Forge");
  });
  it("uses the agreed application id", () => {
    expect(APP_ID).toBe("com.thecodingfacility.warforge");
  });
  it("serves the API under /api/v1", () => {
    expect(API_PREFIX).toBe("/api/v1");
  });
});
