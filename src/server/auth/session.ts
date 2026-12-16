import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db";
import { sessions, users } from "../db/schema";
import { newId } from "../ids";
import { requireSecret } from "../secrets";

export const SESSION_COOKIE = "cc_s";
const TTL_DAYS = 60;
const key = () => new TextEncoder().encode(requireSecret("SESSION_SECRET"));

export type User = typeof users.$inferSelect;
export interface Session { id: string; user: User; isAdmin: boolean }

export async function createSession(userId: number, meta: { ip: string; ua: string }) {
  const id = newId();
  const expiresAt = new Date(Date.now() + TTL_DAYS * 86400_000);
  await db.insert(sessions).values({ id, userId, ip: meta.ip.slice(0, 64), userAgent: meta.ua.slice(0, 255), expiresAt });
  const [u] = await db.select({ tv: users.tokenVersion }).from(users).where(eq(users.id, userId));
  const token = await new SignJWT({ sid: id, tv: u?.tv ?? 0 })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(expiresAt).sign(key());
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", expires: expiresAt });
  return id;
}

/** Current session (validated against DB once per request). */
export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  let sid: string, tv: number;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    sid = String(payload.sid);
    tv = Number(payload.tv ?? 0);
  } catch {
    return null;
  }
  const [row] = await db.select({ s: sessions, u: users }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sid), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()), eq(users.active, true)))
    .limit(1);
  if (!row || row.u.tokenVersion !== tv) return null;
  if (Date.now() - row.s.lastSeenAt.getTime() > 3600_000) {
    void db.update(sessions).set({ lastSeenAt: new Date(), expiresAt: new Date(Date.now() + TTL_DAYS * 86400_000) }).where(eq(sessions.id, sid)).catch(() => {});
  }
  return { id: sid, user: row.u, isAdmin: row.u.role === "admin" };
});

export async function logout(sessionId: string) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sessionId));
  (await cookies()).delete(SESSION_COOKIE);
}

/** Sign out every device (password change, user deactivated). */
export async function logoutEverywhere(userId: number) {
  const [u] = await db.select({ tv: users.tokenVersion }).from(users).where(eq(users.id, userId));
  await db.update(users).set({ tokenVersion: (u?.tv ?? 0) + 1 }).where(eq(users.id, userId));
  await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
}
