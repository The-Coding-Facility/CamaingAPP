import { motion } from "motion/react";
import { useTheme } from "./ThemeProvider.js";

/** Leather binding with dashed stitching and a slow candle glow. */
export function FantasyBackdrop() {
  const { reduceMotion } = useTheme();
  return (
    <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: -1, overflow: "hidden", background: "radial-gradient(120% 80% at 50% 30%, #3a1d12, #2a160f 55%, #1a0d08)" }}>
      <div style={{ position: "absolute", inset: 6, border: "1px dashed rgba(196,154,90,.45)", borderRadius: 10 }} />
      <motion.div
        style={{ position: "absolute", inset: 0, background: "radial-gradient(60% 45% at 50% 40%, rgba(255,214,150,.18), transparent 70%)" }}
        animate={reduceMotion ? undefined : { opacity: [0.55, 0.85, 0.6, 0.55] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}
