import { AnimatePresence, motion } from "motion/react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { TutorialState } from "../state/tutorials.js";
import { useText2 } from "../state/text2.js";
import { useTheme } from "../theme/ThemeProvider.js";

/** A page's tip, shown above its content until "Got it". */
export function TutorialCard({ tip }: { tip: TutorialState }) {
  const { t } = useTranslation();
  const tx = useText2();
  const { reduceMotion } = useTheme();
  const titleId = useId();
  return (
    <AnimatePresence initial={false}>
      {tip.open && tip.tutorial && (
        <motion.aside
          aria-labelledby={titleId}
          className="wf-panel"
          style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 14, borderLeft: "3px solid var(--wf-info, var(--wf-accent))", overflow: "hidden" }}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.25 }}
        >
          <span className="wf-kicker">{t("tutorial.kicker")}</span>
          <strong id={titleId} style={{ fontSize: 17 }}>
            {tx(tip.tutorial.title)}
          </strong>
          <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{tx(tip.tutorial.text)}</p>
          <button type="button" className="wf-btn" style={{ alignSelf: "flex-end" }} onClick={tip.close}>
            {t("common.gotIt")}
          </button>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

/** The "?" in a page's header: opens the page's tip again. */
export function TutorialHelp({ tip }: { tip: TutorialState }) {
  const { t } = useTranslation();
  if (!tip.tutorial) return null;
  return (
    <button type="button" className="wf-btn wf-btn-ghost" aria-label={t("tutorial.show")} title={t("tutorial.show")} aria-pressed={tip.open} onClick={tip.open ? tip.close : tip.show} style={{ minHeight: 44, minWidth: 44, padding: "0 8px", fontWeight: 700, fontSize: 18 }}>
      ?
    </button>
  );
}
