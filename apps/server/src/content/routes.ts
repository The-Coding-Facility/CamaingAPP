import type { FastifyInstance } from "fastify";
import { CONTENT_SCHEMAS, type ContentKind } from "@warforge/shared";
import type { AppDeps } from "../app.js";
import { HttpError } from "../errors.js";
import { requireAdmin } from "../guards.js";
import { parseBody } from "../validate.js";
import { contentFor, deleteContent, listContent, putContent } from "./store.js";

const kindOf = (k: string): ContentKind => {
  if (!(k in CONTENT_SCHEMAS)) throw new HttpError(404, "NOT_FOUND", "Unknown content kind");
  return k as ContentKind;
};

/** Field Manual, tutorials and announcements (spec §7): everyone reads, admins write. */
export function registerContentRoutes(app: FastifyInstance, deps: AppDeps): void {
  const { db } = deps;
  app.get("/content", async (req) => contentFor(db, req.user?.role ?? null));

  app.get<{ Params: { kind: string } }>("/admin/content/:kind", async (req) => {
    requireAdmin(req);
    return listContent(db, kindOf(req.params.kind));
  });

  app.put<{ Params: { kind: string; id: string } }>("/admin/content/:kind/:id", async (req) => {
    requireAdmin(req);
    const kind = kindOf(req.params.kind);
    const item = parseBody(CONTENT_SCHEMAS[kind], req.body) as { id: string };
    if (item.id !== req.params.id) throw new HttpError(400, "ID_MISMATCH", "The id in the address and the body differ");
    putContent(db, kind, item);
    return item;
  });

  app.delete<{ Params: { kind: string; id: string } }>("/admin/content/:kind/:id", async (req, reply) => {
    requireAdmin(req);
    if (!deleteContent(db, kindOf(req.params.kind), req.params.id)) throw new HttpError(404, "NOT_FOUND", "No such entry");
    return reply.code(204).send();
  });
}
