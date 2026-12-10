import { DEFAULT_CONTENT, type Announcement, type ContentDto, type ContentKind, type Text2 } from "@warforge/shared";
import type { Db } from "../db.js";

/** Server settings (key/value, JSON values). */
export function getSetting<T>(db: Db, key: string): T | null {
  const row = db.get<{ value: string }>("SELECT value FROM settings WHERE key = ?", key);
  return row ? (JSON.parse(row.value) as T) : null;
}
export function setSetting(db: Db, key: string, value: unknown): void {
  if (value === null || value === undefined) db.run("DELETE FROM settings WHERE key = ?", key);
  else db.run("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
}

export function listContent<T>(db: Db, kind: ContentKind): T[] {
  return db.all<{ json: string }>("SELECT json FROM content WHERE kind = ?", kind).map((r) => JSON.parse(r.json) as T);
}
export function putContent(db: Db, kind: ContentKind, item: { id: string }): void {
  db.run("INSERT INTO content (kind, id, json) VALUES (?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET json = excluded.json", kind, item.id, JSON.stringify(item));
}
export function deleteContent(db: Db, kind: ContentKind, id: string): boolean {
  const gone = db.run("DELETE FROM content WHERE kind = ? AND id = ?", kind, id).changes > 0;
  // Remember it, so a later version's defaults do not bring it back.
  if (gone) setSetting(db, "content_deleted", [...new Set([...(getSetting<string[]>(db, "content_deleted") ?? []), `${kind}:${id}`])]);
  return gone;
}

/**
 * Brings the default Field Manual, roadmap, update notes and tutorials of this version into the server
 * (on every start): new defaults are added, defaults the admin never touched follow their new text, and
 * whatever an admin changed or deleted stays as the admin left it.
 */
export function seedContent(db: Db): void {
  db.transaction(() => {
    const deleted = new Set(getSetting<string[]>(db, "content_deleted") ?? []);
    // The defaults as last written by this function (absent on servers set up with 0.5.0).
    const last = getSetting<Record<string, string>>(db, "content_defaults") ?? {};
    const next: Record<string, string> = {};
    for (const kind of ["handbook", "roadmap", "notes", "tutorials"] as const) {
      for (const item of DEFAULT_CONTENT[kind]) {
        const key = `${kind}:${item.id}`;
        const json = JSON.stringify(item);
        next[key] = json;
        if (deleted.has(key)) continue;
        const stored = db.get<{ json: string }>("SELECT json FROM content WHERE kind = ? AND id = ?", kind, item.id)?.json;
        if (stored === undefined || (stored === last[key] && stored !== json)) putContent(db, kind, item);
      }
    }
    setSetting(db, "content_defaults", next);
  });
}

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

/** Everything the Field Manual, the menu and the tutorials show, for this viewer. */
export function contentFor(db: Db, role: "admin" | "user" | null): ContentDto {
  const announcements = listContent<Announcement>(db, "announcements")
    .filter((a) => a.active && (a.audience === "all" || role === "admin"))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    handbook: listContent<ContentDto["handbook"][number]>(db, "handbook").sort(byOrder),
    roadmap: listContent<ContentDto["roadmap"][number]>(db, "roadmap").sort(byOrder),
    notes: listContent<ContentDto["notes"][number]>(db, "notes").sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true })),
    tutorials: listContent<ContentDto["tutorials"][number]>(db, "tutorials"),
    announcements,
    versionText: getSetting<string>(db, "version_text"),
  };
}

export const welcomeMessage = (db: Db) => getSetting<Text2>(db, "welcome");
