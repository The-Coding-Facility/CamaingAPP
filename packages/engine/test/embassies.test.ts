import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { migrateState } from "../src/migrate.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const cmd = (s: GameState, pid: string, c: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, c).state;
const run = (s: GameState, pid: string, c: Parameters<typeof applyCommand>[3]) => applyCommand(s, mode, pid, c);
const code = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return (e as { code?: string }).code;
  }
  return "no error";
};
const next = (s: GameState) => endRound(s, mode).state;
const advanced = (build: (s: GameState) => void = () => undefined) =>
  realmGame((s) => {
    s.settings.advancedDiplomacy = true;
    build(s);
  });
const answer = (s: GameState, pid: string, accept = true) => cmd(s, pid, { type: "answerOffer", offerId: s.diplomacy.offers.find((o) => o.to === pid)!.id, accept });

describe("negotiations", () => {
  it("opens negotiations through an offer that needs a round and an answer", () => {
    const s0 = cmd(advanced(), "A", { type: "openNegotiations", to: "B" });
    expect(s0.diplomacy.offers).toHaveLength(1);
    expect(s0.diplomacy.offers[0]).toMatchObject({ from: "A", to: "B", kind: "negotiations", arrivesRound: s0.round + 1 });
    const s1 = next(s0);
    const r = run(s1, "B", { type: "answerOffer", offerId: s1.diplomacy.offers[0]!.id, accept: true });
    expect(r.state.diplomacy.negotiations).toEqual([{ parties: ["A", "B"], since: s1.round }]);
    expect(r.state.diplomacy.treaties).toHaveLength(0);
    expect(r.events.map((e) => e.kind)).toContain("offerAnswered");
    expect(r.events.map((e) => e.kind)).not.toContain("treatyMade");
  });

  it("refuses a second offer while one travels or negotiations stand", () => {
    const s0 = cmd(advanced(), "A", { type: "openNegotiations", to: "B" });
    expect(code(() => cmd(s0, "A", { type: "openNegotiations", to: "B" }))).toBe("ALREADY");
    const s1 = answer(next(s0), "B");
    expect(code(() => cmd(s1, "B", { type: "openNegotiations", to: "A" }))).toBe("ALREADY");
    expect(code(() => cmd(s1, "A", { type: "openNegotiations", to: "A" }))).toBe("SELF");
    expect(code(() => cmd(s1, "A", { type: "openNegotiations", to: "Z" }))).toBe("UNKNOWN_PLAYER");
  });

  it("creates one negotiation when both offered each other", () => {
    const s0 = advanced((s) => {
      s.diplomacy.offers.push({ id: "o1", from: "A", to: "B", kind: "negotiations", arrivesRound: s.round, byHost: false }, { id: "o2", from: "B", to: "A", kind: "negotiations", arrivesRound: s.round, byHost: false });
    });
    const s1 = cmd(s0, "B", { type: "answerOffer", offerId: "o1", accept: true });
    const s2 = cmd(s1, "A", { type: "answerOffer", offerId: "o2", accept: true });
    expect(s2.diplomacy.negotiations).toHaveLength(1);
    expect(s2.diplomacy.offers).toHaveLength(0);
  });

  it("needs advanced diplomacy", () => {
    expect(code(() => cmd(realmGame(), "A", { type: "openNegotiations", to: "B" }))).toBe("ADVANCED_DIPLOMACY_OFF");
  });

  it("upgrades v5 saves", () => {
    const old = structuredClone(advanced()) as unknown as Record<string, unknown> & { diplomacy: Record<string, unknown> };
    old.version = 5;
    delete old.diplomacy.negotiations;
    delete old.diplomacy.embassies;
    const s = migrateState(old as unknown as GameState, mode);
    expect(s.version).toBe(6);
    expect(s.diplomacy.negotiations).toEqual([]);
    expect(s.diplomacy.embassies).toEqual([]);
  });
});
