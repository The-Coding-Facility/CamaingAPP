import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme/ThemeProvider.js";

interface Props {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
}

/** Bottom sheet: an unrolled scroll in Fantasy, a sliding HUD panel in Sci-Fi. */
export function Sheet({ open, title, onClose, children }: Props) {
  const { t } = useTranslation();
  const { reduceMotion } = useTheme();
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div style={{ position: "fixed", inset: 0, zIndex: 50 }}>
          <motion.div
            aria-hidden="true"
            onClick={onClose}
            style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.55)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.section
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="wf-panel wf-sheet"
            style={{ position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "88%", overflowY: "auto", margin: "0 auto", maxWidth: 720, padding: "18px 18px calc(24px + env(safe-area-inset-bottom))", boxSizing: "border-box" }}
            initial={reduceMotion ? { opacity: 0 } : { y: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ duration: reduceMotion ? 0.15 : 0.35, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <h2 id={titleId} className="wf-title" style={{ fontSize: 22 }}>
                {title}
              </h2>
              <button type="button" className="wf-btn wf-btn-ghost" onClick={onClose} aria-label={t("common.close")}>
                ✕
              </button>
            </header>
            {children}
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
