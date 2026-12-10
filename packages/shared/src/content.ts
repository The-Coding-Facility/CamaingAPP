import { z } from "zod";

/** Text in both app languages. */
export const Text2Schema = z.object({ en: z.string().trim().min(1).max(4000), de: z.string().trim().min(1).max(4000) }).strict();
export type Text2 = z.infer<typeof Text2Schema>;

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,59}$/, "lowercase letters, digits, - and _");

export const ManualEntrySchema = z.object({ id, question: Text2Schema, answer: Text2Schema, tags: z.array(z.string().max(30)).max(10), order: z.number().int() }).strict();
export const RoadmapItemSchema = z
  .object({ id, title: Text2Schema, text: Text2Schema, status: z.enum(["idea", "planned", "progress", "done"]), target: z.string().trim().min(1).max(30), order: z.number().int() })
  .strict();
export const UpdateNoteSchema = z.object({ id, version: z.string().trim().min(1).max(20), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text: Text2Schema }).strict();
export const TutorialSchema = z.object({ id, title: Text2Schema, text: Text2Schema }).strict();
export const AnnouncementSchema = z.object({ id, text: Text2Schema, audience: z.enum(["all", "admins"]), active: z.boolean(), createdAt: z.string() }).strict();

export type ManualEntry = z.infer<typeof ManualEntrySchema>;
export type RoadmapItem = z.infer<typeof RoadmapItemSchema>;
export type UpdateNote = z.infer<typeof UpdateNoteSchema>;
export type Tutorial = z.infer<typeof TutorialSchema>;
export type Announcement = z.infer<typeof AnnouncementSchema>;

export const CONTENT_SCHEMAS = {
  handbook: ManualEntrySchema,
  roadmap: RoadmapItemSchema,
  notes: UpdateNoteSchema,
  tutorials: TutorialSchema,
  announcements: AnnouncementSchema,
} as const;
export type ContentKind = keyof typeof CONTENT_SCHEMAS;
export const CONTENT_KINDS = Object.keys(CONTENT_SCHEMAS) as ContentKind[];
export type ContentItem<K extends ContentKind> = z.infer<(typeof CONTENT_SCHEMAS)[K]>;

/** Field Manual, tutorials and announcements as one answer (`GET /content`). */
export interface ContentDto {
  handbook: ManualEntry[];
  roadmap: RoadmapItem[];
  notes: UpdateNote[];
  tutorials: Tutorial[];
  /** Active announcements for this viewer. */
  announcements: Announcement[];
  /** Admin's version text under the title (null = the app version). */
  versionText: string | null;
}

/** Pages with a tutorial card. */
export const TUTORIAL_PAGES = [
  "menu", "campaigns", "wizard", "join", "manual", "overview", "atlas", "armies", "economy", "research", "abilities", "market",
  "edicts", "diplomacy", "messages", "calendar", "quests", "events", "logs", "players", "settings",
] as const;
export type TutorialPage = (typeof TUTORIAL_PAGES)[number];
