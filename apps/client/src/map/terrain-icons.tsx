import type { ModeData } from "@warforge/modes";

/**
 * Small line drawings of each terrain, drawn in the middle of a field (0.6.0), on a 20 × 20 grid around 0,0.
 * Stroke only, in the current colour: ink on the Fantasy parchment, light lines in Sci-Fi.
 * A terrain a mode adds without a drawing here shows the first letter of its name.
 */
export const TERRAIN_GLYPHS: Record<string, string> = {
  plains: "M-7 4 L-6 -1 M-5 4 L-5 -2 M-3 4 L-4 0 M3 3 L4 -2 M5 3 L5 -3 M7 3 L6 -1 M-9 5 H-1 M1 4 H9",
  forest: "M-3 -8 L1 -1 H-1 L2 4 H-8 L-5 -1 H-7 Z M-3 4 V7 M5 -4 L8 2 H6.5 L9 6 H1 L3.5 2 H2 Z M5 6 V8",
  jungle: "M0 8 Q1.5 2 0 -3 M0 -3 Q-4 -6 -8 -3 M0 -3 Q4 -6 8 -3 M0 -3 Q-2 -8 -6 -8 M0 -3 Q2 -8 6 -8 M-8 8 H8",
  swamp: "M-8 5 H8 M-5 7.5 H5 M-4 5 V-2 M0 5 V-6 M4 5 V-3 M-0.8 -8 H0.8 V-5 H-0.8 Z M3.2 -5 H4.8 V-2 H3.2 Z",
  desert: "M-9 4 Q-5 -2 -1 4 M-3 4 Q2 -4 8 4 M-9 7 H9 M5 -7 m-2 0 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0",
  quicksand: "M0 0 m-1 0 a1 1 0 1 1 2 0 a2.5 2.5 0 1 1 -5 0 a4 4 0 1 1 8 0 a5.5 5.5 0 1 1 -11 0",
  mountains: "M-9 6 L-2 -5 L2 1 L4 -2 L9 6 Z M-4.5 -1 L-2 0 L0 -2",
  high_mountains: "M-9 7 L-3 -8 L1 -1 L4 -5 L9 7 Z M-5.5 -2 L-3 -1 L-1 -3 M2.5 -3 L4 -2 L5.5 -3",
  river: "M-8 -3 Q-6 -5 -4 -3 T0 -3 T4 -3 T8 -3 M-8 2 Q-6 0 -4 2 T0 2 T4 2 T8 2",
  frozen_river: "M-8 4 Q-6 2 -4 4 T0 4 T4 4 T8 4 M0 -8 V-1 M-3 -6.5 L3 -2.5 M3 -6.5 L-3 -2.5",
  ford: "M-8 -2 Q-6 -4 -4 -2 T0 -2 T4 -2 T8 -2 M-6.5 4 a1.5 1.1 0 1 0 3 0 a1.5 1.1 0 1 0 -3 0 M-1.5 4 a1.5 1.1 0 1 0 3 0 a1.5 1.1 0 1 0 -3 0 M3.5 4 a1.5 1.1 0 1 0 3 0 a1.5 1.1 0 1 0 -3 0",
  ruins: "M-8 7 H8 M-6 7 V-3 M-7 -3 H-5 M-2.5 7 V-6 L-0.5 -4.5 M2 7 V0 L3.5 -1 M5.5 7 V-4 M4.5 -4 H6.5",
};

/** One <symbol> per terrain of the mode, referenced by every field with <use href="#wf-terrain-…">. */
export function TerrainSymbols({ mode, name }: { mode: ModeData; name(id: string): string }) {
  return (
    <>
      {Object.keys(mode.terrain).map((id) => (
        <symbol key={id} id={`wf-terrain-${id}`} viewBox="-10 -10 20 20" overflow="visible">
          {TERRAIN_GLYPHS[id] ? (
            <path d={TERRAIN_GLYPHS[id]} fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <text y={4} textAnchor="middle" fontSize={12} fontFamily="var(--wf-font-display)" fill="currentColor">
              {name(id).slice(0, 1).toUpperCase()}
            </text>
          )}
        </symbol>
      ))}
    </>
  );
}
