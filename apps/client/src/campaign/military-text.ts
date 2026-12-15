import type { Wound } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { Localized } from "../state/localized.js";

type Loc = (txt: Localized | undefined | null) => string;

/** Text of an injury from the mode's 2D6 table ("2d6:4" → "Eye injury: BS -1 for 3 rounds."). */
export function injuryText(mode: ModeData, loc: Loc, w: Pick<Wound, "roll">): string {
  const entry = mode.battle.injuries.character.twoD6[String(w.roll) as keyof ModeData["battle"]["injuries"]["character"]["twoD6"]];
  return loc(entry?.text) || `2D6 ${w.roll}`;
}

/** Name of a unit type. */
export const unitTypeName = (mode: ModeData, loc: Loc, typeId: string) => loc(mode.units.types[typeId]?.name) || typeId;

/**
 * Display name of a force (0.10.0): the wagon and food-ship groups the game names itself are shown with the mode's
 * word in the viewer's language; every other name as its owner gave it.
 */
export function forceName(mode: ModeData, loc: Loc, f: { kind?: string | null; name?: string | null }, fallback = ""): string {
  const label = f.kind === "wagon" ? mode.labels.wagon : f.kind === "convoy" ? mode.labels.convoy : undefined;
  if (label && (!f.name || f.name === label.en)) return loc(label) || f.name || fallback;
  return f.name || fallback;
}
