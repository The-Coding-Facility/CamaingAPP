import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import de from "./de.json" with { type: "json" };
import en from "./en.json" with { type: "json" };
import type { Language } from "../state/settings.js";

/** Initializes i18next once; English is the main language, German via the toggle. */
export function initI18n(language: Language) {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, de: { translation: de } },
      lng: language,
      fallbackLng: "en",
      interpolation: { escapeValue: false },
    });
  } else if (i18n.language !== language) void i18n.changeLanguage(language);
  return i18n;
}

export { i18n };
