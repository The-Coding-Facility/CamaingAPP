import { useEffect, useRef, useState } from "react";
import { useTheme } from "../theme/ThemeProvider.js";

/** Counts from the old value to the new one (about half a second); jumps straight there with reduced motion. */
export function AnimatedNumber({ value, duration = 600 }: { value: number; duration?: number }) {
  const { reduceMotion } = useTheme();
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (reduceMotion || start === value || typeof requestAnimationFrame !== "function") {
      setShown(value);
      return;
    }
    let frame = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - (1 - p) ** 3;
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      setShown(value);
    };
  }, [value, reduceMotion, duration]);
  return <>{shown}</>;
}
