import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Makes sure `<Documents>/War-Forge/modes` exists. On first start (or when a mode folder is
 * missing) the shipped YAML files are copied there; files the user already has are never overwritten.
 * Returns the folder path.
 */
export function ensureModesFolder(documentsDir: string, bundledDir: string): string {
  const target = join(documentsDir, "War-Forge", "modes");
  mkdirSync(target, { recursive: true });
  if (!existsSync(bundledDir)) return target;
  for (const mode of readdirSync(bundledDir)) {
    const src = join(bundledDir, mode);
    if (!statSync(src).isDirectory() || !existsSync(join(src, "mode.yaml"))) continue;
    const dst = join(target, mode);
    mkdirSync(dst, { recursive: true });
    for (const file of readdirSync(src)) {
      if (!file.endsWith(".yaml")) continue;
      const to = join(dst, file);
      if (!existsSync(to)) copyFileSync(join(src, file), to);
    }
  }
  return target;
}

/** All mode folders as { folder: { "terrain.yaml": text, … } }. */
export function readModeFolders(dir: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  if (!existsSync(dir)) return out;
  for (const mode of readdirSync(dir)) {
    const folder = join(dir, mode);
    if (!statSync(folder).isDirectory() || !existsSync(join(folder, "mode.yaml"))) continue;
    out[mode] = Object.fromEntries(readdirSync(folder).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(folder, f), "utf8")]));
  }
  return out;
}
