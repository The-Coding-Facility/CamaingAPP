import { randomInt } from "node:crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

/** Invite code like "7QK2-M9XA" (Crockford base32, no ambiguous letters). */
export function newInviteCode(): string {
  return `${part()}-${part()}`;
}

/** Short player id like "p-3f9a". */
export function newPlayerId(): string {
  return `p-${randomInt(0x10000, 0xfffff).toString(16)}`;
}
