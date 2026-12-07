import { AnimatePresence, motion, type TargetAndTransition, type Transition } from "motion/react";
import type { ReactNode } from "react";
import type { ThemeId } from "./resolve.js";
import { useTheme } from "./ThemeProvider.js";

export type PageDirection = "forward" | "back";

interface Props {
  themeId?: ThemeId;
  pageKey: string;
  direction?: PageDirection;
  children: ReactNode;
}

interface Variant {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
  transition: Transition;
}

const TURN = 0.75;
const SCAN = 0.7;

function variants(theme: ThemeId, direction: PageDirection, reduce: boolean): Variant {
  if (reduce) {
    return { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.15 } };
  }
  if (theme === "fantasy") {
    // Forward: the old page lifts and turns over around its left edge, revealing the new one beneath.
    // Back: the previous page swings back in from the left on top of the current one.
    return direction === "forward"
      ? {
          initial: { rotateY: 0, zIndex: 1 },
          animate: { rotateY: 0, zIndex: 1 },
          exit: { rotateY: -180, zIndex: 2, transition: { duration: TURN, ease: [0.6, 0.05, 0.3, 1] } },
          transition: { duration: TURN },
        }
      : {
          initial: { rotateY: -180, zIndex: 2 },
          animate: { rotateY: 0, zIndex: 2, transition: { duration: TURN, ease: [0.6, 0.05, 0.3, 1] } },
          exit: { opacity: 1, zIndex: 1, transition: { duration: TURN } },
          transition: { duration: TURN },
        };
  }
  // Sci-Fi: a scanner line runs top → bottom and "redraws" the new page behind it.
  return {
    initial: { clipPath: "inset(0% 0% 100% 0%)", zIndex: 2 },
    animate: { clipPath: "inset(0% 0% 0% 0%)", zIndex: 2, transition: { duration: SCAN, ease: "linear" } },
    exit: { opacity: 0, zIndex: 1, transition: { delay: SCAN - 0.1, duration: 0.1 } },
    transition: { duration: SCAN },
  };
}

/** Wraps tab content: book page turn (Fantasy), scanner reveal (Sci-Fi), short fade (reduced motion). */
export function PageTransition({ themeId, pageKey, direction = "forward", children }: Props) {
  const ctx = useTheme();
  const theme = themeId ?? ctx.theme;
  const v = variants(theme, direction, ctx.reduceMotion);
  return (
    <div style={{ position: "relative", display: "grid", perspective: theme === "fantasy" ? 1800 : undefined }}>
      <AnimatePresence initial={false}>
        <motion.div
          key={pageKey}
          data-page={pageKey}
          style={{ gridArea: "1 / 1", transformOrigin: "left center", backfaceVisibility: "hidden", minWidth: 0 }}
          initial={v.initial}
          animate={v.animate}
          exit={v.exit}
          transition={v.transition}
        >
          {children}
        </motion.div>
      </AnimatePresence>
      {theme === "scifi" && !ctx.reduceMotion && (
        <AnimatePresence initial={false}>
          <motion.div
            key={`scan-${pageKey}`}
            aria-hidden="true"
            style={{ gridArea: "1 / 1", position: "absolute", left: 0, right: 0, height: 2, zIndex: 3, pointerEvents: "none", background: "#7fe3ff", boxShadow: "0 0 12px 2px rgba(127,227,255,.8), 0 0 40px 6px rgba(255,59,71,.35)" }}
            initial={{ top: "0%", opacity: 1 }}
            animate={{ top: "100%", opacity: [1, 1, 0], transition: { duration: SCAN, ease: "linear" } }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
          />
        </AnimatePresence>
      )}
    </div>
  );
}
