import { motion } from "motion/react";
import { useMemo } from "react";
import { useTheme } from "./ThemeProvider.js";

/** Dark grid, twinkling stars, a slowly turning range ring and a scanning band. */
export function SciFiBackdrop() {
  const { reduceMotion } = useTheme();
  const stars = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: `${(i * 37) % 100}%`,
        top: `${(i * 61) % 100}%`,
        delay: (i % 7) * 0.6,
        size: i % 5 === 0 ? 2 : 1,
      })),
    [],
  );
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        overflow: "hidden",
        background: "radial-gradient(90% 55% at 80% 15%, rgba(120,14,24,.55), transparent 70%), radial-gradient(70% 45% at 10% 95%, rgba(90,10,20,.45), transparent 70%), #07080b",
      }}
    >
      <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,59,71,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,59,71,.06) 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
      {stars.map((s, i) => (
        <motion.span
          key={i}
          style={{ position: "absolute", left: s.left, top: s.top, width: s.size, height: s.size, background: "#e8ecf2", borderRadius: 1 }}
          animate={reduceMotion ? { opacity: 0.5 } : { opacity: [0.2, 1, 0.2] }}
          transition={{ duration: 3, delay: s.delay, repeat: Infinity }}
        />
      ))}
      <motion.div
        style={{ position: "absolute", left: "50%", top: "18%", width: 520, height: 520, marginLeft: -260, borderRadius: "50%", border: "1px dashed rgba(255,59,71,.22)" }}
        animate={reduceMotion ? undefined : { rotate: 360 }}
        transition={{ duration: 80, repeat: Infinity, ease: "linear" }}
      />
      {!reduceMotion && (
        <motion.div
          style={{ position: "absolute", left: 0, right: 0, height: 80, background: "linear-gradient(180deg, rgba(255,59,71,0), rgba(255,59,71,.08), rgba(255,59,71,0))" }}
          initial={{ top: "-20%" }}
          animate={{ top: "120%" }}
          transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
        />
      )}
    </div>
  );
}
