export type Lang = "en" | "de";
export interface LocalizedText {
  en: string;
  de: string;
}

/** Picks the text for a language; falls back to English. */
export function tx(text: LocalizedText, lang: Lang): string {
  return text[lang] || text.en;
}
