import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { UserDto } from "@warforge/shared";
import type { Db } from "../db.js";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const newId = () => randomUUID();

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  role: "admin" | "user";
  banned: number;
}

export function toUserDto(row: UserRow): UserDto {
  return { id: row.id, email: row.email, displayName: row.display_name, role: row.role };
}

export function createSession(db: Db, userId: string, days: number): string {
  const token = newToken();
  const expires = new Date(Date.now() + days * 86400_000).toISOString();
  db.run("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha256(token), userId, expires);
  return token;
}

export function userForToken(db: Db, token: string): UserDto | undefined {
  const row = db.get<UserRow & { expires_at: string }>(
    "SELECT u.id, u.email, u.display_name, u.role, u.banned, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
    sha256(token),
  );
  if (!row || row.banned || row.expires_at < new Date().toISOString()) return undefined;
  return toUserDto(row);
}

export function deleteSession(db: Db, token: string): void {
  db.run("DELETE FROM sessions WHERE token_hash = ?", sha256(token));
}
