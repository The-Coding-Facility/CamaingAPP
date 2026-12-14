import type { ModeData } from "@warforge/modes";
import { useLocalized } from "../state/localized.js";

/**
 * Signs for buildings and extensions (0.9.0): line drawings on a 16 × 16 grid, stroke in the current colour,
 * like the research kind icons. A mode names the sign with `icon:` in buildings.yaml; a name missing here
 * shows the first letter of the building's name instead.
 */
export const GLYPHS: Record<string, string> = {
  crown: "M2.5 12 H13.5 M2.5 12 L2 5 L5.5 8 L8 3.5 L10.5 8 L14 5 L13.5 12",
  house: "M2.5 7.5 L8 3 L13.5 7.5 M4 6.5 V13 H12 V6.5 M6.5 13 V9.5 H9.5 V13",
  wheat: "M8 14 V3 M8 5 L5.5 3.5 M8 5 L10.5 3.5 M8 8 L5.5 6.5 M8 8 L10.5 6.5 M8 11 L5.5 9.5 M8 11 L10.5 9.5",
  tree: "M8 14 V10.5 M8 2 L13 10.5 H3 Z",
  pick: "M5 14 L10.5 3.8 M4.5 3.5 Q10 1.5 14 6.5",
  anvil: "M2 4.5 H13.5 V6.5 Q11 7.5 10 7.5 V10.5 L12 12.5 H4 L6 10.5 V7.5 Q3.5 7.5 2 4.5 Z",
  tower: "M4.5 14 V5 H11.5 V14 Z M4.5 5 V2.5 H6 V4 H7.3 V2.5 H8.7 V4 H10 V2.5 H11.5 V5 M7 14 V11.5 Q8 10 9 11.5 V14 M7.3 7.5 H8.7",
  star: "M8 2 L9.6 6.4 L14 6.6 L10.6 9.4 L11.8 13.8 L8 11.3 L4.2 13.8 L5.4 9.4 L2 6.6 L6.4 6.4 Z",
  book: "M8 4.5 Q5 2.5 2 3.5 V12.5 Q5 11.5 8 13.5 Q11 11.5 14 12.5 V3.5 Q11 2.5 8 4.5 Z M8 4.5 V13.5",
  mug: "M3.5 4 H10.5 V13 H3.5 Z M10.5 6 H12 Q13.5 6 13.5 7.5 V9.5 Q13.5 11 12 11 H10.5 M5.5 6.5 V10.5 M8 6.5 V10.5",
  gear: "M8 4 A4 4 0 1 1 8 12 A4 4 0 1 1 8 4 Z M8 6.5 A1.5 1.5 0 1 1 8 9.5 A1.5 1.5 0 1 1 8 6.5 Z M8 2 V4 M8 12 V14 M2 8 H4 M12 8 H14 M3.8 3.8 L5.2 5.2 M10.8 10.8 L12.2 12.2 M3.8 12.2 L5.2 10.8 M10.8 5.2 L12.2 3.8",
  flag: "M4 14.5 V2 M4 3 Q6.5 1.5 9 3 T13.5 3 V8.5 Q11 10 9 8.5 T4 8.5",
  flask: "M6.5 2.5 H9.5 M7 2.5 V6.5 L3 13 Q2.8 13.5 3.5 13.5 H12.5 Q13.2 13.5 13 13 L9 6.5 V2.5 M5 10 H11",
  column: "M3 3 H13 M4 5 H12 M3 13.5 H13 M4 11.5 H12 M5.5 5 V11.5 M8 5 V11.5 M10.5 5 V11.5",
  banner: "M3.5 2 H12.5 M5 2 V12 L8 9.5 L11 12 V2 M8 4.5 V7",
  road: "M5.5 2 L3.5 14 M10.5 2 L12.5 14 M8 3 V5 M8 7 V9 M8 11 V13",
  bed: "M2.5 4 V13 M13.5 9 V13 M2.5 9 H13.5 M2.5 11 H13.5 M4.5 9 V7 H8 V9",
  coin: "M8 2.5 A5.5 5.5 0 1 1 8 13.5 A5.5 5.5 0 1 1 8 2.5 Z M8 5 A3 3 0 1 1 8 11 A3 3 0 1 1 8 5 Z",
  chest: "M2.5 7 H13.5 V13 H2.5 Z M2.5 7 V5.5 Q2.5 3.5 4.5 3.5 H11.5 Q13.5 3.5 13.5 5.5 V7 M7 7 V9 H9 V7",
  apple: "M8 5 Q5 3 3.5 5.5 Q2 9 4.5 12.5 Q6 14 8 13 Q10 14 11.5 12.5 Q14 9 12.5 5.5 Q11 3 8 5 Z M8 5 Q8 3 9.5 1.8",
  field: "M2 13 L5.5 3.5 H10.5 L14 13 Z M8 3.5 V13 M4.2 7 H11.8 M3 10 H13",
  mill: "M6 14.5 L7 7.5 H9 L10 14.5 Z M8 6 L3.5 1.5 M8 6 L12.5 1.5 M8 6 L3 10.5 M8 6 L13 10.5",
  cow: "M4 5 Q2 4.5 1.5 3 M12 5 Q14 4.5 14.5 3 M4 5 H12 V9 Q12 13 8 13 Q4 13 4 9 Z M6 10.5 H10 M6 7 V7.2 M10 7 V7.2",
  fire: "M8 14 Q3.5 14 3.5 9.5 Q3.5 6 7 2 Q7.5 5.5 9.5 6.5 Q10 4.5 11 4 Q12.5 6.5 12.5 9.5 Q12.5 14 8 14 Z M8 14 Q6 14 6 11.5 Q6 10 8 8.5 Q10 10 10 11.5 Q10 14 8 14",
  paper: "M4 2 H10 L13 5 V14 H4 Z M10 2 V5 H13 M6 8 H11 M6 10.5 H11",
  saw: "M2 7.5 L10 4 V10.5 L9 11.5 L8 10.5 L7 11.5 L6 10.5 L5 11.5 L4 10.5 L3 11.5 L2 10.5 Z M10 3.5 H13.5 Q14.5 3.5 14.5 4.5 V10 Q14.5 11 13.5 11 H10 M11.5 5.5 H13 V8.5 H11.5 Z",
  block: "M2.5 6 L8 3 L13.5 6 V11 L8 14 L2.5 11 Z M2.5 6 L8 9 L13.5 6 M8 9 V14",
  ingot: "M2 11.5 H14 L12 6.5 H4 Z M4 6.5 L5.5 4.5 H10.5 L12 6.5",
  rail: "M5 2 V14 M11 2 V14 M3.5 4 H12.5 M3.5 8 H12.5 M3.5 12 H12.5",
  gem: "M4.5 3 H11.5 L14 6.5 L8 14 L2 6.5 Z M2 6.5 H14 M6 3 L5.5 6.5 L8 14 M10 3 L10.5 6.5 L8 14",
  stairs: "M2 14 V11 H5 V8 H8 V5 H11 V2 H14 V14 Z",
  sword: "M13.5 2.5 L11 3.2 L5 9.2 L6.8 11 L12.8 5 Z M3.5 8.5 L7.5 12.5 M4.8 11.2 L2.5 13.5",
  shield: "M8 2 L13.5 4 V8 Q13.5 12 8 14.5 Q2.5 12 2.5 8 V4 Z M8 2 V14.5",
  arrow: "M2.5 13.5 L13.5 2.5 M13.5 2.5 H9.5 M13.5 2.5 V6.5 M6 10 H3.5 M6 10 V12.5 M4.5 11.5 H2 M4.5 11.5 V14",
  helmet: "M3.5 13.5 V7.5 Q3.5 2.5 8 2.5 Q12.5 2.5 12.5 7.5 V13.5 Z M3.5 8 H12.5 M8 8 V13.5",
  horse: "M5 14 Q5 9 7 7 L4 7.5 Q2.5 7.5 2.5 6 L6.5 3 Q7.5 1.5 8.5 2.5 Q13 3.5 13.5 9 Q13.5 12 12.5 14 Z M7.5 4.8 V5",
  hammer: "M7 4 L9.5 1.5 L14.5 6.5 L12 9 Z M9.5 6.5 L2.5 13.5",
  skull: "M8 2 Q13.5 2 13.5 7.5 Q13.5 10 11.5 10.5 V13.5 H4.5 V10.5 Q2.5 10 2.5 7.5 Q2.5 2 8 2 Z M5.2 6.5 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 M8.2 6.5 a1.3 1.3 0 1 0 2.6 0 a1.3 1.3 0 1 0 -2.6 0 M6.5 13.5 V11.5 M8 13.5 V11.5 M9.5 13.5 V11.5",
  eye: "M1.5 8 Q8 1 14.5 8 Q8 15 1.5 8 Z M5.8 8 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0",
  wall: "M2 4 H14 V13 H2 Z M2 7 H14 M2 10 H14 M6 4 V7 M10 4 V7 M4 7 V10 M8 7 V10 M12 7 V10 M6 10 V13 M10 10 V13",
  herb: "M8 14 V6 M8 9 Q4 9 3 5 Q7 4.5 8 9 M8 7 Q12 7 13 3 Q9 2.5 8 7 M8 12 Q11 12 12 9.5 Q9 9 8 12",
  map: "M2 4 L6 2.5 L10 4 L14 2.5 V12 L10 13.5 L6 12 L2 13.5 Z M6 2.5 V12 M10 4 V13.5",
  potion: "M6.5 2 H9.5 M7 2 V5.5 Q3 7 3 10 Q3 14 8 14 Q13 14 13 10 Q13 7 9 5.5 V2 M3.5 10 H12.5",
  moon: "M10.5 2.5 A6 6 0 1 0 13.5 11 A4.8 4.8 0 1 1 10.5 2.5 Z",
  scroll: "M4.5 2.5 H13 Q14 2.5 14 3.5 V4.5 H12 M4.5 2.5 Q3 2.5 3 4 V12 Q3 13.5 4.5 13.5 M12 2.5 V12 Q12 13.5 10.5 13.5 H4.5 Q6 13.5 6 12 V11 M6 6 H10 M6 8.5 H10",
  cart: "M2 5 H11 V10 H2 Z M11 7 L14.5 5 M3 12 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 M7.5 12 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0",
  link: "M6.5 9.5 L9.5 6.5 M7 4.5 L8.5 3 Q10.5 1 12.5 3 Q14.5 5 12.5 7 L11 8.5 M9 11.5 L7.5 13 Q5.5 15 3.5 13 Q1.5 11 3.5 9 L5 7.5",
  drop: "M8 2 Q12.5 8 12.5 10 Q12.5 14 8 14 Q3.5 14 3.5 10 Q3.5 8 8 2 Z",
  hourglass: "M3.5 2 H12.5 M3.5 14 H12.5 M4.5 2 Q4.5 6 8 8 Q11.5 6 11.5 2 M4.5 14 Q4.5 10 8 8 Q11.5 10 11.5 14",
  // 0.10.0 (Starfall)
  rocket: "M8 1.5 Q11.5 4 11 9.5 L12.5 12 H10 L9 13 H7 L6 12 H3.5 L5 9.5 Q4.5 4 8 1.5 Z M8 5 A1.3 1.3 0 1 1 8 7.6 A1.3 1.3 0 1 1 8 5 Z M7 13 L8 15 L9 13",
  satellite: "M6.5 6.5 L9.5 9.5 M5.5 8 L8 5.5 L10.5 8 L8 10.5 Z M1.5 4 L4 1.5 L7 4.5 L4.5 7 Z M9 11.5 L11.5 9 L14.5 12 L12 14.5 Z M2.5 11 Q2.5 13.5 5 13.5",
  atom: "M8 6.8 A1.2 1.2 0 1 1 8 9.2 A1.2 1.2 0 1 1 8 6.8 Z M2 8 A6 2.5 0 1 0 14 8 A6 2.5 0 1 0 2 8 Z M5 2.8 A6 2.5 60 1 0 11 13.2 A6 2.5 60 1 0 5 2.8 Z M5 13.2 A6 2.5 -60 1 0 11 2.8 A6 2.5 -60 1 0 5 13.2 Z",
  planet: "M8 3.5 A4.5 4.5 0 1 1 8 12.5 A4.5 4.5 0 1 1 8 3.5 Z M3.6 10.8 Q0.5 13 2 13.5 Q4.5 14.2 9.5 11.2 Q14.5 8 14.8 5.2 Q15 3.8 12.4 5.2",
};

/** One sign, decorative (the text next to it names the thing). */
export function Glyph({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg data-glyph={name} aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" style={{ flex: "none", overflow: "visible" }}>
      <path d={GLYPHS[name] ?? ""} fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The sign of a building, or of one of its extensions: its `icon`, else the first letter of its name. */
export function BuildingSign({ mode, typeId, extensionId, size = 16 }: { mode: ModeData; typeId: string; extensionId?: string; size?: number }) {
  const loc = useLocalized();
  const building = mode.buildings[typeId];
  const def = extensionId ? building?.extensions[extensionId] : building;
  if (def?.icon && GLYPHS[def.icon]) return <Glyph name={def.icon} size={size} />;
  const letter = loc(def?.name).slice(0, 1).toUpperCase() || "?";
  return (
    <svg data-sign-letter aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" style={{ flex: "none", overflow: "visible" }}>
      <text x={8} y={12.5} textAnchor="middle" fontSize={12} fontFamily="var(--wf-font-display)" fill="currentColor">
        {letter}
      </text>
    </svg>
  );
}
