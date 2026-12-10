import type { Text2 } from "@warforge/shared";
import { useSettings } from "./settings.js";

/** Picks the current app language from a `{ en, de }` text. */
export function useText2(): (t: Text2 | null | undefined) => string {
  const lang = useSettings((s) => s.language);
  return (t) => (t ? (lang === "de" ? t.de : t.en) : "");
}
