import { useEffect, useRef, useState } from "react";
import { useTheme } from "../theme/ThemeProvider.js";

/**
 * Counts from the shown value to the new one (about half a second); jumps straight there with reduced motion.
 * A new value in the middle of a count continues from the number on screen (0.10.0), never from the old target.
 */
export function AnimatedNumber({ value, duration = 600 }: { value: number; duration?: number }) {
  const { reduceMotion } = useTheme();
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  const show = (n: number) => {
    current.current = n;
    setShown(n);
  };
  useEffect(() => {
    const start = current.current;
    if (reduceMotion || start === value || typeof requestAnimationFrame !== "function") {
      show(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - p) ** 3;
      show(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion, duration]);
  return <>{shown}</>;
}
