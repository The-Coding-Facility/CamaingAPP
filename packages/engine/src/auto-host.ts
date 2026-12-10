import type { ModeData } from "@warforge/modes";
import { battleInfo, openBattles } from "./battle.js";
import { chooseFieldFate, choiceNeeded, decide, rollFate } from "./battle-commands.js";
import { rollDie } from "./rng.js";
import { endRound } from "./round.js";
import type { GameEvent, GameState } from "./types.js";

/** True when every realm still in the game is ready (inactive host, spec §8). */
export function readyToAdvance(state: GameState): boolean {
  const alive = Object.values(state.players).filter((p) => !p.eliminated);
  return alive.length > 0 && alive.every((p) => p.ready);
}

/**
 * Without a host the open battles are rolled (spec §9.14): each side rolls a D6 plus its tactical
 * advantage, the higher wins (a tie goes to the defender); open fate rolls are rolled and a field is
 * taken over. Mutates `state`.
 */
export function autoResolveBattles(state: GameState, mode: ModeData, events: GameEvent[]): void {
  for (const b of openBattles(state)) {
    if (b.status === "open" || !b.result) {
      const info = battleInfo(state, mode, b);
      const sides = b.sides.filter((s) => !s.retreated);
      let best = sides[0]!;
      let bestRoll = -Infinity;
      for (const side of sides) {
        const roll = rollDie(state.rng, 6) + (info.advantage[side.playerId]?.score ?? 0);
        if (roll > bestRoll || (roll === bestRoll && side.role === "defender")) {
          best = side;
          bestRoll = roll;
        }
      }
      decide(state, mode, b, { winner: best.playerId, outcomes: {} }, events);
    }
    for (const [id, fate] of Object.entries(b.fates)) if (!fate.done && b.status === "decided") rollFate(state, mode, b, id, undefined, events);
    if (b.status === "decided" && choiceNeeded(state, b) && !b.choice) chooseFieldFate(state, mode, b, "takeOver", events);
  }
}

/**
 * Inactive host (spec §8): ends the round as the host would, rolling any battles it starts or
 * that are still open. Never mutates `input`.
 */
export function advanceWithoutHost(input: GameState, mode: ModeData): { state: GameState; events: GameEvent[] } {
  let state = input;
  const events: GameEvent[] = [];
  for (let i = 0; i < 3; i++) {
    if (state.phase === "intermission") {
      state = structuredClone(state);
      const rolled: GameEvent[] = [];
      autoResolveBattles(state, mode, rolled);
      state.log.push(...rolled);
      events.push(...rolled);
    }
    const res = endRound(state, mode);
    state = res.state;
    events.push(...res.events);
    if (state.phase !== "intermission") break;
  }
  return { state, events };
}
