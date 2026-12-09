import { and, count, eq, isNull } from "drizzle-orm";
import { db } from "./db";
import { notifications, users } from "./db/schema";
import { emailLayout, esc, sendEmail } from "./email";

export type NotifyType = "client_change" | "client_accept" | "client_view" | "render_done" | "render_failed";

export async function notify(userId: number, projectId: number | null, type: NotifyType, data: Record<string, unknown> = {}) {
  await db.insert(notifications).values({ userId, projectId, type, data });
}

export async function unreadCount(userId: number) {
  const [r] = await db.select({ n: count() }).from(notifications).where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}

/** Email the seller (their language). */
export async function emailSeller(userId: number, subject: Record<string, string>, body: Record<string, string>, link: string, projectId?: number) {
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (!u?.active) return;
  const l = u.locale;
  const cta = { en: "Open project", pt: "Abrir projeto", es: "Abrir proyecto" }[l];
  await sendEmail(u.email, subject[l] ?? subject.en, emailLayout(`<p>${body[l] ?? body.en}</p>`, { href: link, label: cta }), projectId);
}

export { esc };
