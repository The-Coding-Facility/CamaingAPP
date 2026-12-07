import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useSettings, type Language } from "../state/settings.js";
import de from "./de.json" with { type: "json" };
import en from "./en.json" with { type: "json" };

let subscribed = false;

/** Initializes i18next once (English main language, German via the toggle) and follows the language setting. */
export function initI18n(language: Language) {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, de: { translation: de } },
      lng: language,
      fallbackLng: "en",
      interpolation: { escapeValue: false },
    });
  } else if (i18n.language !== language) void i18n.changeLanguage(language);
  if (!subscribed) {
    subscribed = true;
    useSettings.subscribe((s, prev) => {
      if (s.language !== prev.language) {
        void i18n.changeLanguage(s.language);
        if (typeof document !== "undefined") document.documentElement.lang = s.language;
      }
    });
  }
  return i18n;
}

export { i18n };
