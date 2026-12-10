import { describe, expect, it } from "vitest";
import { applyCommand } from "../src/commands.js";
import { applyHostCommand } from "../src/host-commands.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { score } from "../src/victory.js";
import { crowns } from "./helpers.js";
import { realmGame } from "./realm-fixture.js";

const mode = crowns();
const next = (s: GameState) => endRound(s, mode).state;
const strip = (s: GameState, pid: string) => {
  for (const f of Object.values(s.fields)) if (f.ownerId === pid) Object.assign(f, { ownerId: null, buildings: [], controlBy: {} });
  for (const [id, f] of Object.entries(s.forces)) if (f.ownerId === pid) delete s.forces[id];
};

describe("victory", () => {
  it("the last realm standing wins; the loser becomes a spectator", () => {
    const s = next(realmGame((st) => strip(st, "B")));
    expect(s.players.B!.eliminated).toBe(true);
    expect(s.phase).toBe("ended");
    expect(s.winners).toEqual(["A"]);
    expect(s.log.some((e) => e.kind === "campaignEnded" && e.visibleTo === "all")).toBe(true);
    expect(() => applyCommand(s, mode, "A", { type: "planMove", forceId: "a1", to: "1,0" })).toThrow(expect.objectContaining({ code: "PHASE" }));
    expect(applyCommand(s, mode, "B", { type: "sendMessage", channel: "proclamation", text: "Well fought." }).state.messages).toHaveLength(1);
    expect(() => endRound(s, mode)).toThrow(expect.objectContaining({ code: "PHASE" }));
  });

  it("an eliminated realm may only chat", () => {
    const s = realmGame((st) => (st.players.B!.eliminated = true));
    expect(() => applyCommand(s, mode, "B", { type: "setReady", ready: true })).toThrow(expect.objectContaining({ code: "ELIMINATED" }));
  });

  it("domination: a realm with enough of the claimable land wins", () => {
    const build = (st: GameState) => {
      st.settings.victory = "domination";
      st.settings.dominationPct = 15;
    };
    expect(next(realmGame(build)).phase).toBe("orders");
    const s = next(realmGame((st) => {
      build(st);
      for (const id of ["-1,0", "-1,1", "0,1", "0,-1"]) Object.assign(st.fields[id]!, { ownerId: "A", buildings: [{ id: `s${id}`, typeId: "settlement", extensions: [] }] });
    }));
    expect(s.winners).toEqual(["A"]);
  });

  it("round limit: after the last round the best score wins", () => {
    const s = next(realmGame((st) => {
      st.settings.victory = "roundLimit";
      st.settings.roundLimit = 4;
    }));
    expect(score(s, mode, "A")).toBeGreaterThan(score(s, mode, "B"));
    expect(s.winners).toEqual(["A"]);
    expect(s.log.find((e) => e.kind === "campaignEnded")!.data).toMatchObject({ reason: "roundLimit" });
  });

  it("allies with a blood pact win together", () => {
    const s = next(realmGame((st) => {
      st.diplomacy.treaties.push({ id: "t1", kind: "blood_pact", parties: ["A", "B"], since: 1, endsRound: null });
    }));
    expect(s.phase).toBe("ended");
    expect(s.winners).toEqual(["A", "B"]);
  });

  it("the host may end the campaign and name the winners", () => {
    const { state } = applyHostCommand(realmGame(), mode, { type: "endCampaign", winners: ["B"] });
    expect(state.phase).toBe("ended");
    expect(state.winners).toEqual(["B"]);
  });
});
