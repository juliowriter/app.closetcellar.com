import { randomBytes, createHash, timingSafeEqual } from "node:crypto";

export const newId = (bytes = 16) => randomBytes(bytes).toString("hex");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** URL-safe unguessable slug (e.g. public page). */
export const newSlug = (len = 10) => randomBytes(len).toString("base64url").slice(0, len);
