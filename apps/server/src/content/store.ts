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
  return db.run("DELETE FROM content WHERE kind = ? AND id = ?", kind, id).changes > 0;
}

/** Puts the default Field Manual and tutorials into a new server, once. */
export function seedContent(db: Db): void {
  if (getSetting(db, "content_seeded")) return;
  db.transaction(() => {
    for (const kind of ["handbook", "roadmap", "notes", "tutorials"] as const) for (const item of DEFAULT_CONTENT[kind]) putContent(db, kind, item);
    setSetting(db, "content_seeded", true);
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
