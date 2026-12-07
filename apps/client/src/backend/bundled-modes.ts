import { loadMode, type ModeData } from "@warforge/modes";
import "../../../../modes/logic.js";

declare global {
  interface Window {
    /** Provided by the Windows app: the editable mode files next to the installation. */
    warforgeDesktop?: { getModeFiles(): Record<string, Record<string, string>> | null; openModesFolder(): Promise<string> };
  }
}

const files = import.meta.glob("../../../../modes/*/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

function bundledFolders(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split("/");
    const folder = parts[parts.length - 2]!;
    const file = parts[parts.length - 1]!;
    (out[folder] ??= {})[file] = text;
  }
  return out;
}

/** Modes for the offline Test mode: shipped with the app (or the desktop app's editable copies). Invalid folders are skipped. */
export function loadBundledModes(): Record<string, ModeData> {
  const folders = (typeof window !== "undefined" && window.warforgeDesktop?.getModeFiles()) || bundledFolders();
  const modes: Record<string, ModeData> = {};
  for (const [folder, texts] of Object.entries(folders)) {
    const res = loadMode(texts);
    if (res.ok) modes[res.mode.meta.id] = res.mode;
    else console.warn(`[modes] ${folder} has errors`, res.errors);
  }
  return modes;
}
