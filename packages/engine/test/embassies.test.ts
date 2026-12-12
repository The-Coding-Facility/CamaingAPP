import { describe, expect, it } from "vitest";
import { armyPopulation, soldierPopulation } from "../src/army.js";
import { applyCommand } from "../src/commands.js";
import { economyOf } from "../src/economy.js";
import { embassyReady, embassyStaff } from "../src/embassies.js";
import { applyHostCommand } from "../src/host-commands.js";
import { migrateState } from "../src/migrate.js";
import { projectFor } from "../src/project.js";
import { endRound } from "../src/round.js";
import type { GameState } from "../src/types.js";
import { visibleFieldIds } from "../src/vision.js";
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
    expect(s.version).toBe(7);
    expect(s.diplomacy.negotiations).toEqual([]);
    expect(s.diplomacy.embassies).toEqual([]);
  });
});

/** A has learned the embassy, negotiations A–B stand, advanced diplomacy on (fog of war on). */
const talks = (build: (s: GameState) => void = () => undefined) =>
  advanced((s) => {
    s.players.A!.research.done.push("f1_m");
    s.diplomacy.negotiations.push({ parties: ["A", "B"], since: s.round });
    build(s);
  });
const embassyAt = (s: GameState, fieldId = "3,0") => cmd(s, "A", { type: "buildEmbassy", hostId: "B", fieldId });
const ready = (build: (s: GameState) => void = () => undefined) => next(embassyAt(talks(build)));
const emb = (s: GameState) => s.diplomacy.embassies[0]!;

describe("embassies", () => {
  it("builds an embassy on a field of the other realm", () => {
    const s0 = talks();
    const before = economyOf(s0, mode, "A").population;
    const s = embassyAt(s0);
    expect(s.players.A!.resources.gold).toBe(1000 - 500);
    expect(s.diplomacy.embassies).toEqual([{ id: expect.any(String), ownerId: "A", hostId: "B", fieldId: "3,0", readyRound: s.round + 1, extensions: [] }]);
    const after = economyOf(s, mode, "A").population;
    expect(after.envoys).toBe(1);
    expect(after.idle).toBe(before.idle - 1);
  });

  it("is finished at once with Diplomatic Ambition", () => {
    const s = embassyAt(talks((st) => st.players.A!.research.done.push("union_1_c")));
    expect(emb(s).readyRound).toBe(s.round);
    expect(embassyReady(emb(s), s.round)).toBe(true);
  });

  it("refuses an embassy without its conditions", () => {
    expect(code(() => embassyAt(talks((s) => (s.players.A!.research.done = []))))).toBe("RESEARCH_REQUIRED");
    expect(code(() => embassyAt(talks((s) => (s.diplomacy.negotiations = []))))).toBe("NO_NEGOTIATIONS");
    expect(code(() => embassyAt(talks(), "1,0"))).toBe("NOT_THEIR_FIELD");
    const far = talks((s) => {
      s.fields["-3,0"]!.ownerId = "B";
    });
    expect(code(() => embassyAt(far, "-3,0"))).toBe("NOT_VISIBLE");
    expect(code(() => embassyAt(embassyAt(talks())))).toBe("ALREADY");
    expect(code(() => embassyAt(talks((s) => (s.players.A!.resources.gold = 499))))).toBe("NOT_ENOUGH_RESOURCES");
    const crowded = talks((s) => (s.players.A!.resources.population = economyOf(s, mode, "A").population.army));
    expect(code(() => embassyAt(crowded))).toBe("NOT_ENOUGH_POPULATION");
    expect(code(() => embassyAt(talks((s) => (s.settings.advancedDiplomacy = false))))).toBe("ADVANCED_DIPLOMACY_OFF");
    expect(code(() => cmd(talks(), "A", { type: "build", fieldId: "1,0", buildingId: "embassy" }))).toBe("FOREIGN_ONLY");
  });

  it("builds extensions only in a finished embassy", () => {
    const building = embassyAt(talks((s) => s.players.A!.research.done.push("f1_g")));
    expect(code(() => cmd(building, "A", { type: "buildEmbassyExtension", embassyId: emb(building).id, extensionId: "trade_agreement" }))).toBe("NOT_READY");
    const s0 = next(building);
    const gold = s0.players.A!.resources.gold;
    const s = cmd(s0, "A", { type: "buildEmbassyExtension", embassyId: emb(s0).id, extensionId: "trade_agreement" });
    expect(s.players.A!.resources.gold).toBe(gold - 100);
    expect(emb(s).extensions).toEqual(["trade_agreement"]);
    expect(code(() => cmd(s, "A", { type: "buildEmbassyExtension", embassyId: emb(s).id, extensionId: "trade_agreement" }))).toBe("ALREADY");
    expect(code(() => cmd(s, "A", { type: "buildEmbassyExtension", embassyId: emb(s).id, extensionId: "peace_treaty" }))).toBe("RESEARCH_REQUIRED");
    expect(code(() => cmd(s, "A", { type: "buildEmbassyExtension", embassyId: emb(s).id, extensionId: "moat" }))).toBe("UNKNOWN_EXTENSION");
    expect(code(() => cmd(s, "B", { type: "buildEmbassyExtension", embassyId: emb(s).id, extensionId: "peace_treaty" }))).toBe("NOT_YOURS");
  });

  it("gates treaties behind the matching extension", () => {
    const s0 = ready((s) => s.players.A!.research.done.push("f1_g"));
    const offer = (s: GameState) => cmd(s, "A", { type: "proposeTreaty", to: "B", kind: "trade_agreement" });
    expect(code(() => offer(s0))).toBe("EMBASSY_NEEDED");
    const s1 = cmd(s0, "A", { type: "buildEmbassyExtension", embassyId: emb(s0).id, extensionId: "trade_agreement" });
    expect(offer(s1).diplomacy.offers.at(-1)).toMatchObject({ from: "A", to: "B", kind: "trade_agreement" });
    // No gate for the non-aggression pact, for the host, or without advanced diplomacy.
    expect(cmd(s0, "B", { type: "proposeTreaty", to: "A", kind: "non_aggression" }).diplomacy.offers).toHaveLength(1);
    expect(applyHostCommand(s0, mode, { type: "createOffer", from: "A", to: "B", kind: "trade_agreement" }).state.diplomacy.offers).toHaveLength(1);
    const off = structuredClone(s0);
    off.settings.advancedDiplomacy = false;
    expect(offer(off).diplomacy.offers).toHaveLength(1);
  });

  it("lets the host realm expel an embassy", () => {
    const s0 = ready((s) => s.players.A!.research.done.push("f1_g"));
    const s1 = cmd(s0, "A", { type: "buildEmbassyExtension", embassyId: emb(s0).id, extensionId: "trade_agreement" });
    const withTreaty = structuredClone(s1);
    withTreaty.diplomacy.treaties.push({ id: "t1", kind: "trade_agreement", parties: ["A", "B"], since: withTreaty.round, endsRound: null });
    expect(code(() => cmd(withTreaty, "A", { type: "expelEmbassy", embassyId: emb(withTreaty).id }))).toBe("NOT_YOURS");
    const gold = withTreaty.players.A!.resources.gold;
    const r = run(withTreaty, "B", { type: "expelEmbassy", embassyId: emb(withTreaty).id });
    expect(r.state.diplomacy.embassies).toEqual([]);
    expect(r.state.diplomacy.negotiations).toEqual([]);
    expect(r.state.players.A!.resources.gold).toBe(gold);
    expect(r.events).toContainEqual(expect.objectContaining({ kind: "embassyExpelled", visibleTo: ["A", "B"] }));
    // The treaty stays; a new offer of its kind needs an embassy again.
    expect(r.state.diplomacy.treaties.map((t) => t.kind)).toEqual(["trade_agreement"]);
    r.state.diplomacy.treaties = [];
    expect(code(() => cmd(r.state, "A", { type: "proposeTreaty", to: "B", kind: "trade_agreement" }))).toBe("EMBASSY_NEEDED");
  });

  it("counts embassy staff when recruiting", () => {
    const soldier = { kind: "unit" as const, name: "Spears", typeId: "infantry", models: 10, points: 100, equipment: [], skills: [] };
    const tight = (s: GameState) => {
      s.players.A!.resources.population = armyPopulation(s, mode, "A") + soldierPopulation(mode, soldier);
      return s;
    };
    const recruit = (s: GameState) => cmd(s, "A", { type: "recruit", fieldId: "0,0", siteId: "capA", soldier });
    expect(recruit(tight(talks())).recruitments).toHaveLength(1);
    const s = embassyAt(talks());
    expect(embassyStaff(s, mode, "A")).toBe(1);
    expect(code(() => recruit(tight(s)))).toBe("NOT_ENOUGH_POPULATION");
  });
});

describe("embassies across rounds", () => {
  it("announces a finished embassy at round start", () => {
    const r = endRound(embassyAt(talks()), mode);
    expect(r.events).toContainEqual(expect.objectContaining({ kind: "embassyBuilt", visibleTo: ["A", "B"] }));
    expect(endRound(r.state, mode).events.map((e) => e.kind)).not.toContain("embassyBuilt");
  });

  it("loses the embassy when the field changes hands or a realm falls", () => {
    for (const change of [(s: GameState) => (s.fields["3,0"]!.ownerId = "A"), (s: GameState) => (s.players.B!.eliminated = true)]) {
      const s0 = ready();
      change(s0);
      const r = endRound(s0, mode);
      expect(r.state.diplomacy.embassies).toEqual([]);
      expect(r.events).toContainEqual(expect.objectContaining({ kind: "embassyLost", visibleTo: ["A", "B"] }));
    }
  });

  it("shows the embassy field, and with a spy network the whole host realm", () => {
    const far = (s: GameState) => {
      s.fields["-3,0"]!.ownerId = "B";
      s.players.A!.research.done.push("union_1_b");
    };
    const s0 = ready(far);
    s0.forces.a1!.fieldId = "-3,3"; // A's army out of sight of 3,0
    const seen = visibleFieldIds(s0, mode, "A");
    expect(seen.has("-3,0")).toBe(false);
    const s1 = cmd(s0, "A", { type: "buildEmbassyExtension", embassyId: emb(s0).id, extensionId: "spy_network" });
    const spied = visibleFieldIds(s1, mode, "A");
    expect(spied.has("-3,0")).toBe(true);
    expect(spied.has("3,0")).toBe(true);
  });

  it("shows the embassy to owner, host realm, game host and onlookers who see its field", () => {
    const s = ready((st) => {
      st.players.C = { ...structuredClone(st.players.B!), id: "C", name: "Cleo" };
      st.fields["-3,3"]!.ownerId = "C"; // far from the embassy; keeps Cleo in the game
    });
    const embassiesFor = (st: GameState, who: string) => projectFor(st, mode, who).diplomacy.embassies.length;
    expect(embassiesFor(s, "A")).toBe(1);
    expect(embassiesFor(s, "B")).toBe(1);
    expect(embassiesFor(s, "host")).toBe(1);
    expect(embassiesFor(s, "C")).toBe(0);
    const open = structuredClone(s);
    open.settings.fogOfWar = false;
    expect(embassiesFor(open, "C")).toBe(1);
    expect(projectFor(open, mode, "C").diplomacy.negotiations).toEqual([]);
  });
});
