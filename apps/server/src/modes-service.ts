import { existsSync, readFileSync, readdirSync, statSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import { loadMode, modeOrder, type ModeData, type ModeError } from "@warforge/modes";
import "../../../modes/logic.js";

export interface ModeSummaryInternal {
  id: string;
  data: ModeData;
}

export interface ModesService {
  list(): ModeSummaryInternal[];
  get(id: string): ModeData | undefined;
  /** Current validation errors per mode folder (empty when valid). */
  errors(): Record<string, ModeError[]>;
  close(): void;
}

export function createStubModesService(modes: Record<string, ModeData> = {}): ModesService {
  return {
    list: () => Object.entries(modes).map(([id, data]) => ({ id, data })),
    get: (id) => modes[id],
    errors: () => ({}),
    close: () => undefined,
  };
}

function readFolder(dir: string): Record<string, string> {
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(dir, f), "utf8")]));
}

/**
 * Loads every mode folder under `dir`. With `watch`, reloads on file changes (debounced);
 * a broken edit keeps the last valid version active and records the errors.
 */
export function createModesService(dir: string, opts: { watch: boolean; onReload?: (errors: Record<string, ModeError[]>) => void } = { watch: true }): ModesService {
  const valid = new Map<string, ModeData>();
  let errors: Record<string, ModeError[]> = {};

  const reload = () => {
    const next: Record<string, ModeError[]> = {};
    if (existsSync(dir)) {
      for (const name of readdirSync(dir).sort()) {
        const folder = join(dir, name);
        if (!statSync(folder).isDirectory() || !existsSync(join(folder, "mode.yaml"))) continue;
        let res;
        try {
          res = loadMode(readFolder(folder));
        } catch (e) {
          next[name] = [{ file: "", path: "", message: String(e) }];
          continue;
        }
        if (res.ok) {
          valid.set(res.mode.meta.id, res.mode);
          next[name] = [];
        } else next[name] = res.errors;
      }
    }
    errors = next;
    opts.onReload?.(errors);
  };
  reload();

  let watcher: FSWatcher | undefined;
  let timer: NodeJS.Timeout | undefined;
  if (opts.watch && existsSync(dir)) {
    watcher = watch(dir, { recursive: true }, () => {
      clearTimeout(timer);
      timer = setTimeout(reload, 300);
    });
  }

  return {
    list: () => [...valid.entries()].sort(([, a], [, b]) => modeOrder(a, b)).map(([id, data]) => ({ id, data })),
    get: (id) => valid.get(id),
    errors: () => errors,
    close: () => {
      clearTimeout(timer);
      watcher?.close();
    },
  };
}
