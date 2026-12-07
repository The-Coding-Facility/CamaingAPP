import { useSettings } from "./settings.js";

export interface Localized {
  en: string;
  de: string;
}

/** Picks the text for the current language (falls back to English). */
export function useLocalized() {
  const language = useSettings((s) => s.language);
  return (txt: Localized | undefined | null): string => (txt ? txt[language] || txt.en : "");
}
