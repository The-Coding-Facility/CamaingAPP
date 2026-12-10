import { describe, expect, it } from "vitest";
import { applyCommand, type Command } from "../src/commands.js";
import { relation, treatyBlocker } from "../src/diplomacy.js";
import { applyHostCommand } from "../src/host-commands.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { visibleFieldIds } from "../src/vision.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const cmd = (s: GameState, pid: string, c: Command) => applyCommand(s, mode, pid, c).state;
const next = (s: GameState) => endRound(s, mode).state;
const offerId = (s: GameState) => s.diplomacy.offers.at(-1)!.id;

/** A proposes, the offer arrives next round, B accepts. */
function treaty(kind: string, build: (s: GameState) => void = () => undefined): GameState {
  let s = cmd(realmGame(build), "A", { type: "proposeTreaty", to: "B", kind } as Command);
  s = next(s);
  return cmd(s, "B", { type: "answerOffer", offerId: offerId(s), accept: true });
}

describe("offers", () => {
  it("need a round to arrive; then the recipient can accept", () => {
    const s = cmd(realmGame(), "A", { type: "proposeTreaty", to: "B", kind: "non_aggression" });
    expect(s.diplomacy.offers[0]).toMatchObject({ from: "A", to: "B", kind: "non_aggression", arrivesRound: 5 });
    expect(() => cmd(s, "B", { type: "answerOffer", offerId: offerId(s), accept: true })).toThrow(expect.objectContaining({ code: "NOT_ARRIVED" }));
    expect(() => cmd(next(s), "A", { type: "answerOffer", offerId: offerId(s), accept: true })).toThrow(expect.objectContaining({ code: "NOT_YOURS" }));
    const n = next(s);
    expect(n.log.some((e) => e.kind === "offerArrived" && e.visibleTo.includes("B"))).toBe(true);
    const done = cmd(n, "B", { type: "answerOffer", offerId: offerId(n), accept: true });
    expect(done.diplomacy.offers).toEqual([]);
    expect(done.diplomacy.treaties).toEqual([expect.objectContaining({ kind: "non_aggression", parties: ["A", "B"], endsRound: null })]);
    expect(() => cmd(done, "A", { type: "proposeTreaty", to: "B", kind: "non_aggression" })).toThrow(expect.objectContaining({ code: "ALREADY" }));
  });

  it("can be declined or withdrawn", () => {
    const s = cmd(realmGame(), "A", { type: "proposeTreaty", to: "B", kind: "alliance" });
    expect(cmd(s, "A", { type: "withdrawOffer", offerId: offerId(s) }).diplomacy.offers).toEqual([]);
    const n = next(s);
    const no = cmd(n, "B", { type: "answerOffer", offerId: offerId(n), accept: false });
    expect(no.diplomacy.treaties).toEqual([]);
    expect(no.log.some((e) => e.kind === "offerAnswered" && e.visibleTo.includes("A"))).toBe(true);
  });

  it("check research and the advanced-diplomacy setting", () => {
    const s = realmGame();
    expect(treatyBlocker(s, mode, "A", "B", "peace_treaty")).toBe("RESEARCH_NEEDED");
    expect(() => cmd(s, "A", { type: "proposeTreaty", to: "B", kind: "peace_treaty" })).toThrow(expect.objectContaining({ code: "RESEARCH_NEEDED" }));
    const researched = realmGame((st) => (st.players.A!.research.done = ["f1_h", "f3_o"]));
    expect(treatyBlocker(researched, mode, "A", "B", "peace_treaty")).toBeNull();
    expect(treatyBlocker(researched, mode, "A", "B", "blood_pact")).toBe("ADVANCED_DIPLOMACY_OFF");
    expect(treatyBlocker(realmGame(), mode, "A", "A", "alliance")).toBe("SELF");
  });

  it("the host's offers arrive at once", () => {
    const { state } = applyHostCommand(realmGame(), mode, { type: "createOffer", from: "A", to: "B", kind: "peace_treaty" });
    expect(state.diplomacy.offers[0]).toMatchObject({ byHost: true, arrivesRound: state.round });
    expect(cmd(state, "B", { type: "answerOffer", offerId: offerId(state), accept: true }).diplomacy.treaties).toHaveLength(1);
  });
});

describe("treaties", () => {
  it("a non-aggression pact forbids attacking the partner", () => {
    const s = treaty("non_aggression");
    expect(relation(s, mode, "A", "B").noAttack).toBe(true);
    const near = cmd(cmd(s, "A", { type: "planMove", forceId: "a1", to: "1,0" }), "A", { type: "planMove", forceId: "a1", to: "2,0" });
    expect(() => cmd(near, "A", { type: "planMove", forceId: "a1", to: "3,0" })).toThrow(expect.objectContaining({ code: "TREATY" }));
  });

  it("allies share fields without a battle and share vision", () => {
    const s = treaty("alliance", (st) => (st.forces.b1!.fieldId = "-3,3"));
    expect(visibleFieldIds(s, mode, "A").has("-3,3")).toBe(true);
    const moved = cmd(cmd(s, "A", { type: "planMove", forceId: "a1", to: "-1,1" }), "A", { type: "planMove", forceId: "a1", to: "-2,2" });
    const both = cmd(moved, "B", { type: "planMove", forceId: "b1", to: "-2,2" });
    const after = next(both);
    expect(after.battles).toEqual([]);
    expect(after.forces.a1!.fieldId).toBe("-2,2");
    expect(after.forces.b1!.fieldId).toBe("-2,2");
  });

  it("a cancelled peace treaty holds for its notice rounds", () => {
    const { state } = applyHostCommand(realmGame(), mode, { type: "createOffer", from: "A", to: "B", kind: "peace_treaty" });
    const s = cmd(state, "B", { type: "answerOffer", offerId: offerId(state), accept: true });
    const cancelled = cmd(s, "A", { type: "cancelTreaty", treatyId: s.diplomacy.treaties[0]!.id });
    expect(cancelled.diplomacy.treaties[0]!.endsRound).toBe(s.round + 3);
    let later = cancelled;
    for (let i = 0; i < 3; i++) later = next(later);
    expect(relation(later, mode, "A", "B").noAttack).toBe(true);
    later = next(later);
    expect(relation(later, mode, "A", "B").noAttack).toBe(false);
    expect(later.diplomacy.treaties).toEqual([]);
  });

  it("trade needs a trade agreement; goods arrive one round later", () => {
    const send: Command = { type: "sendResources", to: "B", resources: { wood: 40 } };
    expect(() => cmd(realmGame(), "A", send)).toThrow(expect.objectContaining({ code: "NO_TRADE_AGREEMENT" }));
    const s = treaty("trade_agreement", (st) => (st.players.A!.research.done = ["f1_g"]));
    const sent = cmd(s, "A", send);
    expect(sent.players.A!.resources.wood).toBe(s.players.A!.resources.wood! - 40);
    expect(sent.players.B!.resources.wood).toBe(s.players.B!.resources.wood);
    expect(() => cmd(s, "A", { type: "sendResources", to: "B", resources: { wood: 100000 } })).toThrow(expect.objectContaining({ code: "NOT_ENOUGH_RESOURCES" }));
    const arrived = next(sent);
    expect(arrived.log.some((e) => e.kind === "shipmentArrived" && e.visibleTo.includes("B"))).toBe(true);
    expect(arrived.diplomacy.shipments).toEqual([]);
  });

  it("swaps take both sides' goods when accepted", () => {
    const s = treaty("trade_agreement", (st) => (st.players.A!.research.done = ["f1_g"]));
    const proposed = cmd(s, "A", { type: "proposeSwap", to: "B", give: { wood: 30 }, get: { stone: 20 } });
    expect(proposed.players.A!.resources.wood).toBe(s.players.A!.resources.wood! - 30);
    const n = next(proposed);
    const done = cmd(n, "B", { type: "answerOffer", offerId: offerId(n), accept: true });
    expect(done.players.B!.resources.stone).toBe(n.players.B!.resources.stone! - 20);
    expect(done.diplomacy.shipments.map((x) => x.to).sort()).toEqual(["A", "B"]);
  });
});

describe("teams", () => {
  it("team mates share vision and do not attack each other", () => {
    let s = realmGame((st) => {
      st.settings.teams = true;
      st.forces.b1!.fieldId = "-3,3";
    });
    s = applyHostCommand(s, mode, { type: "setTeam", playerId: "A", team: "Red" }).state;
    s = applyHostCommand(s, mode, { type: "setTeam", playerId: "B", team: "Red" }).state;
    expect(relation(s, mode, "A", "B")).toMatchObject({ noAttack: true, sharedVision: true, sharedVictory: true });
    expect(visibleFieldIds(s, mode, "A").has("-3,3")).toBe(true);
  });
});
