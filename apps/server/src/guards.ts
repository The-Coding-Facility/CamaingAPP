import type { FastifyRequest } from "fastify";
import type { UserDto } from "@warforge/shared";
import { HttpError } from "./errors.js";

export function requireUser(req: FastifyRequest): UserDto {
  if (!req.user) throw new HttpError(401, "UNAUTHORIZED", "Please log in");
  return req.user;
}

export function requireAdmin(req: FastifyRequest): UserDto {
  const user = requireUser(req);
  if (user.role !== "admin") throw new HttpError(403, "ADMIN_ONLY", "Only administrators can do this");
  return user;
}
