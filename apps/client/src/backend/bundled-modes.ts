import { loadMode, modeKey, type ModeData } from "@warforge/modes";
import "../../../../modes/logic.js";

declare global {
  interface Window {
    /** Provided by the Windows app: the editable mode files next to the installation. */
    warforgeDesktop?: { getModeFiles(): Record<string, Record<string, string>> | null; openModesFolder(): Promise<string> };
  }
}

const files = {
  ...(import.meta.glob("../../../../modes/*/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>),
  // 0.12.0: archived mode versions
  ...(import.meta.glob("../../../../modes/*/versions/*/*.yaml", { query: "?raw", import: "default", eager: true }) as Record<string, string>),
};

/** Folder texts by folder: "<mode>" for the newest version, "<mode>/versions/<version>" for an archived one. */
function bundledFolders(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const [path, text] of Object.entries(files)) {
    const parts = path.split("/").slice(path.split("/").indexOf("modes") + 1);
    const file = parts.pop()!;
    (out[parts.join("/")] ??= {})[file] = text;
  }
  return out;
}

/**
 * 0.12.0: modes by key from folder texts — the newest under its id, archived versions ("<mode>/versions/<version>")
 * as "<id>@<version>". An archived folder that does not hold the version its name says is skipped.
 */
export function modesFromFolders(folders: Record<string, Record<string, string>>, fallback: Record<string, Record<string, string>> = {}): Record<string, ModeData> {
  const modes: Record<string, ModeData> = {};
  for (const [folder, texts] of Object.entries(folders)) {
    let res = loadMode(texts);
    if (!res.ok && fallback[folder]) {
      console.warn(`[modes] ${folder}: the edited copy has errors, using the shipped mode`, res.errors);
      res = loadMode(fallback[folder]);
    }
    if (!res.ok) {
      console.warn(`[modes] ${folder} has errors`, res.errors);
      continue;
    }
    const archived = folder.split("/")[2];
    if (archived === undefined) modes[res.mode.meta.id] = res.mode;
    else if (res.mode.meta.version === archived) modes[modeKey(res.mode, true)] = res.mode;
    else console.warn(`[modes] ${folder} does not hold version ${archived}`);
  }
  return modes;
}

/**
 * Modes for the offline Test mode: shipped with the app, or the Windows app's editable copies.
 * A copy that no longer loads (an old copy after an update, or an editing mistake) is replaced by the
 * shipped mode of the same folder; invalid folders without a shipped twin are skipped.
 */
export function loadBundledModes(): Record<string, ModeData> {
  const shipped = bundledFolders();
  const copies = (typeof window !== "undefined" && window.warforgeDesktop?.getModeFiles()) || null;
  if (!copies) return modesFromFolders(shipped);
  // The Windows app's copies hold the newest versions; archived versions always come with the app.
  const archived = Object.fromEntries(Object.entries(shipped).filter(([folder]) => folder.includes("/versions/")));
  return modesFromFolders({ ...copies, ...archived }, shipped);
}
