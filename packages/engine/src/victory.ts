import type { ModeData } from "@warforge/modes";
import { relation } from "./diplomacy.js";
import type { GameEvent, GameState, PlayerId } from "./types.js";

/** Round-limit score (spec §9.24): fields, buildings and extensions, prestige, research. */
export function score(state: GameState, mode: ModeData, pid: PlayerId): number {
  const w = mode.rules.victory.score;
  const p = state.players[pid];
  if (!p) return 0;
  let fields = 0;
  let buildings = 0;
  for (const id of state.fieldOrder) {
    const f = state.fields[id]!;
    if (f.ownerId !== pid) continue;
    fields += 1;
    for (const b of f.buildings) if (!b.roundsLeft) buildings += 1 + b.extensions.length;
  }
  return fields * w.field + buildings * w.building + (p.resources.prestige ?? 0) * w.prestige + p.research.done.length * w.research;
}

/** Realms that win together (blood pacts, teams), as groups of the given players. */
function groups(state: GameState, mode: ModeData, alive: PlayerId[]): PlayerId[][] {
  const out: PlayerId[][] = [];
  for (const pid of alive) {
    const g = out.find((x) => x.some((o) => relation(state, mode, o, pid).sharedVictory));
    if (g) g.push(pid);
    else out.push([pid]);
  }
  return out;
}

/** Ends the campaign with these winners. Mutates `state`. */
export function endCampaign(state: GameState, winners: PlayerId[], reason: string, events: GameEvent[]): void {
  state.phase = "ended";
  state.winners = winners;
  events.push({ round: state.round, kind: "campaignEnded", visibleTo: "all", data: { winners, reason } });
}

/**
 * Round end (spec §9.24): realms without land, forces and recruits are eliminated; the last realm (or
 * shared-victory group) standing wins; domination and the round limit apply when chosen. Mutates `state`.
 */
export function checkVictory(state: GameState, mode: ModeData, events: GameEvent[]): void {
  for (const p of Object.values(state.players)) {
    if (p.eliminated) continue;
    const land = state.fieldOrder.some((id) => state.fields[id]!.ownerId === p.id);
    const army = Object.values(state.forces).some((f) => f.ownerId === p.id) || state.recruitments.some((r) => r.playerId === p.id);
    if (!land && !army) {
      p.eliminated = true;
      events.push({ round: state.round, kind: "eliminated", visibleTo: "all", data: { playerId: p.id } });
    }
  }
  if (Object.keys(state.players).length < 2) return;
  const alive = Object.values(state.players).filter((p) => !p.eliminated).map((p) => p.id);
  const gs = groups(state, mode, alive);
  if (gs.length <= 1) return endCampaign(state, gs[0] ?? [], "annihilation", events);
  const s = state.settings;
  if (s.victory === "domination") {
    const claimable = state.fieldOrder.filter((id) => mode.terrain[state.fields[id]!.terrain]?.claimable).length;
    const share = (g: PlayerId[]) => state.fieldOrder.filter((id) => g.includes(state.fields[id]!.ownerId ?? "")).length / Math.max(1, claimable);
    const best = gs.find((g) => share(g) * 100 >= s.dominationPct);
    if (best) return endCampaign(state, best, "domination", events);
  }
  if (s.victory === "roundLimit" && state.round > s.roundLimit) {
    const total = (g: PlayerId[]) => g.reduce((sum, pid) => sum + score(state, mode, pid), 0);
    const top = Math.max(...gs.map(total));
    return endCampaign(state, gs.filter((g) => total(g) === top).flat(), "roundLimit", events);
  }
}
