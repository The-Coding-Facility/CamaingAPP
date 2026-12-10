import { create } from "zustand";
import type { Text2 } from "@warforge/shared";

/** The admin's welcome message, shown once right after registering (not stored). */
export const useWelcome = create<{ text: Text2 | null; show(text: Text2 | null | undefined): void; clear(): void }>()((set) => ({
  text: null,
  show: (text) => set({ text: text ?? null }),
  clear: () => set({ text: null }),
}));
