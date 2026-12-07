import type { z } from "zod";
import { HttpError } from "./errors.js";

export function parseBody<S extends z.ZodType>(schema: S, body: unknown): z.infer<S> {
  const res = schema.safeParse(body ?? {});
  if (!res.success) throw new HttpError(400, "VALIDATION", "Invalid input", res.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  return res.data;
}
