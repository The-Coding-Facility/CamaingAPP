import { useTranslation } from "react-i18next";
import { useSettings } from "../state/settings.js";

/** EN · DE switch shown on the start screen and the main menu. */
export function LanguagePill() {
  const { t } = useTranslation();
  const language = useSettings((s) => s.language);
  const set = useSettings((s) => s.set);
  const on = { color: "var(--wf-accent)", fontWeight: 700 };
  const off = { opacity: 0.55 };
  return (
    <button type="button" className="wf-btn" aria-label={t("menu.langToggle")} onClick={() => set({ language: language === "en" ? "de" : "en" })} style={{ minHeight: 44, padding: "0 12px", fontSize: 13 }}>
      <span style={language === "en" ? on : off}>EN</span>·<span style={language === "de" ? on : off}>DE</span>
    </button>
  );
}
