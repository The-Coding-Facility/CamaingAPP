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

/**
 * Modes for the offline Test mode: shipped with the app, or the Windows app's editable copies.
 * A copy that no longer loads (an old copy after an update, or an editing mistake) is replaced by the
 * shipped mode of the same folder; invalid folders without a shipped twin are skipped.
 */
export function loadBundledModes(): Record<string, ModeData> {
  const shipped = bundledFolders();
  const copies = (typeof window !== "undefined" && window.warforgeDesktop?.getModeFiles()) || null;
  const folders = copies ?? shipped;
  const modes: Record<string, ModeData> = {};
  for (const [folder, texts] of Object.entries(folders)) {
    let res = loadMode(texts);
    if (!res.ok && copies && shipped[folder]) {
      console.warn(`[modes] ${folder}: the edited copy has errors, using the shipped mode`, res.errors);
      res = loadMode(shipped[folder]);
    }
    if (res.ok) modes[res.mode.meta.id] = res.mode;
    else console.warn(`[modes] ${folder} has errors`, res.errors);
  }
  return modes;
}
