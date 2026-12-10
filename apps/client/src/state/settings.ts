import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { ThemeId } from "../theme/resolve.js";

export type Language = "en" | "de";
export type Tutorials = "normal" | "always" | "off";

export interface SettingsState {
  language: Language;
  theme: ThemeId;
  reduceMotion: boolean;
  battleMode: boolean;
  sound: boolean;
  tutorials: Tutorials;
  /** Base URL of the War-Forge server; null = not chosen yet. */
  serverUrl: string | null;
  token: string | null;
  /** "remote" talks to a server, "local" is the offline Test mode on this device. */
  backendKind: "remote" | "local" | null;
  /** Announcements the player closed on this device. */
  dismissedAnnouncements: string[];
  /** Pages whose tip was shown once (tutorials "normal"). */
  seenTutorials: string[];
  set(patch: Partial<Omit<SettingsState, "set">>): void;
}

/** localStorage can be missing or throw (private mode, some WebViews) — never let that break the app. */
const safeStorage: StateStorage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
  removeItem: (k) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

const browserLanguage = (): Language => {
  try {
    return navigator.language.toLowerCase().startsWith("de") ? "de" : "en";
  } catch {
    return "en";
  }
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      language: browserLanguage(),
      theme: "scifi",
      reduceMotion: false,
      battleMode: false,
      sound: true,
      tutorials: "normal",
      serverUrl: null,
      token: null,
      backendKind: null,
      dismissedAnnouncements: [],
      seenTutorials: [],
      set: (patch) => set(patch),
    }),
    {
      name: "warforge.settings",
      storage: createJSONStorage(() => safeStorage),
      partialize: ({ set: _set, ...rest }) => rest,
    },
  ),
);
