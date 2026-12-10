import { useEffect, useRef, useState } from "react";
import { playSound } from "../sound/sound.js";
import { useTheme } from "../theme/ThemeProvider.js";

const ROLL_MS = 700;

/**
 * A die result that just arrived tumbles through random faces for a moment before it settles.
 * Results that were already there when the window opened show straight away.
 * `sides` is the highest face; `min` the lowest (2 for 2d6).
 */
export function useRolled(value: number | undefined, sides: number, min = 1): { shown: number | undefined; rolling: boolean } {
  const { reduceMotion } = useTheme();
  const prev = useRef(value);
  const [face, setFace] = useState<number | null>(null);
  const rolling = face !== null;
  useEffect(() => {
    const before = prev.current;
    prev.current = value;
    if (value === undefined || before !== undefined) return;
    playSound("dice");
    if (reduceMotion) return;
    const random = () => min + Math.floor(Math.random() * (sides - min + 1));
    setFace(random());
    const tick = window.setInterval(() => setFace(random()), 70);
    const stop = window.setTimeout(() => {
      window.clearInterval(tick);
      setFace(null);
    }, ROLL_MS);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(stop);
      setFace(null);
    };
  }, [value, sides, min, reduceMotion]);
  // The first render after a new result already counts as rolling, so the value never flashes up early.
  const justArrived = value !== undefined && prev.current === undefined && !reduceMotion;
  if (justArrived) return { shown: min, rolling: true };
  return rolling ? { shown: face, rolling: true } : { shown: value, rolling: false };
}
