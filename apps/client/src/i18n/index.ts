import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { useSettings, type Language } from "../state/settings.js";
import en from "./en.json" with { type: "json" };

/**
 * Texts come in two parts per language: "core" (menu, settings, login — what the first screen needs)
 * and "game" (campaign, wizard, Command, Field Manual). Only English core ships in the first download;
 * the rest is fetched on demand, so phones start faster.
 */
type Part = "core" | "game";
type Texts = Record<string, unknown>;

const load: Record<Language, Record<Part, () => Promise<Texts>>> = {
  en: {
    core: async () => en,
    game: async () => (await import("./en-game.json", { with: { type: "json" } })).default,
  },
  de: {
    core: async () => (await import("./de.json", { with: { type: "json" } })).default,
    game: async () => (await import("./de-game.json", { with: { type: "json" } })).default,
  },
};

const have = new Map<string, Texts>([["en:core", en]]);
let gameWanted = false;
let subscribed = false;

/** Adds one part of a language (the tests register everything up front). */
export function registerTexts(language: Language, part: Part, texts: Texts): void {
  have.set(`${language}:${part}`, texts);
  if (i18n.isInitialized) i18n.addResourceBundle(language, "translation", texts, true, true);
}

async function ensure(language: Language, part: Part): Promise<void> {
  if (have.has(`${language}:${part}`)) return;
  registerTexts(language, part, await load[language][part]());
}

/** Makes sure a language's texts are there (and its game texts, once a game screen was opened). */
export async function loadLanguage(language: Language): Promise<void> {
  await ensure(language, "core");
  if (gameWanted) await ensure(language, "game");
}

/** Called by every game screen before it renders: fetches the game texts of English and the current language. */
export async function loadGameTexts(): Promise<void> {
  gameWanted = true;
  const language = useSettings.getState().language;
  await Promise.all([ensure("en", "game"), ensure(language, "game")]);
}

const hasCore = (language: Language) => have.has(`${language}:core`);

async function switchTo(language: Language) {
  try {
    await loadLanguage(language);
  } catch {
    // Offline and these texts not cached: keep the current language rather than showing keys.
    return;
  }
  if (i18n.language !== language) await i18n.changeLanguage(language);
}

function resources() {
  const out: Record<string, { translation: Texts }> = {};
  for (const [key, texts] of have) {
    const language = key.split(":")[0]!;
    out[language] = { translation: { ...(out[language]?.translation ?? {}), ...texts } };
  }
  return out;
}

/** Initializes i18next once (English main language, German via the toggle) and follows the language setting. */
export function initI18n(language: Language) {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources: resources(),
      lng: hasCore(language) ? language : "en",
      fallbackLng: "en",
      interpolation: { escapeValue: false },
    });
  }
  if (i18n.language !== language) void switchTo(language);
  if (!subscribed) {
    subscribed = true;
    useSettings.subscribe((s, prev) => {
      if (s.language !== prev.language) {
        void switchTo(s.language);
        if (typeof document !== "undefined") document.documentElement.lang = s.language;
      }
    });
  }
  return i18n;
}

export { i18n };
