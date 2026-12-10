import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { playSound } from "../sound/sound.js";
import { useTheme } from "../theme/ThemeProvider.js";

/**
 * When the round number grows: "Round N · Season" for about 1.6 s — a turning book page in Fantasy,
 * a scan line in Sci-Fi. With reduced motion only the sound plays.
 */
export function RoundBanner({ round, season }: { round: number; season: string }) {
  const { t } = useTranslation();
  const { theme, reduceMotion } = useTheme();
  const last = useRef(round);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (round <= last.current) {
      last.current = round;
      return;
    }
    last.current = round;
    playSound("round");
    if (reduceMotion) return;
    setShown(round);
    const timer = window.setTimeout(() => setShown(null), 1600);
    return () => window.clearTimeout(timer);
  }, [round, reduceMotion]);
  const fantasy = theme === "fantasy";
  return (
    <AnimatePresence>
      {shown !== null && (
        <motion.div
          role="status"
          aria-live="polite"
          style={{ position: "fixed", inset: 0, zIndex: 60, display: "grid", placeItems: "center", pointerEvents: "none" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <motion.div
            className={fantasy ? "wf-round-page" : "wf-round-scan"}
            style={{ padding: "22px 34px", textAlign: "center", transformOrigin: "left center" }}
            initial={fantasy ? { rotateY: -80, opacity: 0 } : { clipPath: "inset(0 0 100% 0)" }}
            animate={fantasy ? { rotateY: 0, opacity: 1 } : { clipPath: "inset(0 0 0% 0)" }}
            transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <p className="wf-kicker" style={{ margin: 0 }}>
              {t("campaign.newRound")}
            </p>
            <p className="wf-title" style={{ margin: "4px 0 0", fontSize: 30 }}>
              {t("campaign.roundSeason", { n: shown, season })}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
