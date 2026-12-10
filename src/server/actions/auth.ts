"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { passwordTokens, users } from "../db/schema";
import { createSession, getSession, logout, logoutEverywhere } from "../auth/session";
import { hashPassword, verifyPassword, PASSWORD_MIN } from "../auth/password";
import { findPasswordToken, sendPasswordEmail } from "../auth/tokens";
import { hit } from "../rate-limit";
import { newId } from "../ids";
import { requestMeta } from "../request";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/i18n/locales";

export type FormState = { error?: string; ok?: boolean } | undefined;

async function setLocaleCookie(locale: string) {
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 365 * 86400, sameSite: "lax", secure: true });
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const meta = await requestMeta();
  if (!(await hit(`login:ip:${meta.ip}`, 20, 900)) || !(await hit(`login:email:${email}`, 8, 900))) return { error: "rate_limited" };
  const [u] = await db.select().from(users).where(eq(users.email, email));
  const ok = await verifyPassword(password, u?.passwordHash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  if (!u || !ok || !u.active) return { error: "bad_login" };
  await createSession(u.id, meta);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, u.id));
  await setLocaleCookie(u.locale);
  const next = String(fd.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/projects");
}

export async function logoutAction() {
  const s = await getSession();
  if (s) await logout(s.id);
  redirect("/login");
}

export async function forgotAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const meta = await requestMeta();
  if (!(await hit(`forgot:ip:${meta.ip}`, 10, 3600)) || !(await hit(`forgot:email:${email}`, 3, 3600))) return { ok: true };
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (u?.active) await sendPasswordEmail(u, "reset");
  return { ok: true }; // same answer whether or not the email exists
}

export async function resetAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const pw = String(fd.get("password") ?? "");
  if (pw.length < PASSWORD_MIN) return { error: "password_short" };
  if (pw !== String(fd.get("confirm") ?? "")) return { error: "password_mismatch" };
  const row = await findPasswordToken(token);
  if (!row) return { error: "link_expired" };
  await db.update(users).set({ passwordHash: await hashPassword(pw) }).where(eq(users.id, row.u.id));
  await db.update(passwordTokens).set({ usedAt: new Date() }).where(eq(passwordTokens.id, row.t.id));
  await logoutEverywhere(row.u.id);
  await createSession(row.u.id, await requestMeta());
  await setLocaleCookie(row.u.locale);
  redirect("/projects");
}

const profileSchema = z.object({ name: z.string().trim().min(1).max(120), phone: z.string().trim().max(40).optional(), locale: z.enum(LOCALES) });

export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const parsed = profileSchema.safeParse({ name: fd.get("name"), phone: fd.get("phone") || undefined, locale: fd.get("locale") });
  if (!parsed.success) return { error: "invalid" };
  await db.update(users).set({ name: parsed.data.name, phone: parsed.data.phone ?? null, locale: parsed.data.locale }).where(eq(users.id, s.user.id));
  await setLocaleCookie(parsed.data.locale);
  return { ok: true };
}

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const s = await getSession();
  if (!s) redirect("/login");
  const current = String(fd.get("current") ?? "");
  const pw = String(fd.get("password") ?? "");
  if (!(await verifyPassword(current, s.user.passwordHash))) return { error: "bad_password" };
  if (pw.length < PASSWORD_MIN) return { error: "password_short" };
  await db.update(users).set({ passwordHash: await hashPassword(pw) }).where(eq(users.id, s.user.id));
  await logoutEverywhere(s.user.id);
  await createSession(s.user.id, await requestMeta());
  return { ok: true };
}

/** Language switch for screens before login. */
export async function setLocaleAction(locale: Locale) {
  if ((LOCALES as readonly string[]).includes(locale)) await setLocaleCookie(locale);
}

/** Gives the signed-in user a code for their own self-service link (/start?s=<code>); keeps an existing one. */
export async function createWebCodeAction(): Promise<void> {
  const s = await getSession();
  if (!s) redirect("/login");
  const [u] = await db.select({ webCode: users.webCode }).from(users).where(eq(users.id, s.user.id));
  if (!u?.webCode) {
    for (let i = 0; i < 5; i++) {
      try { await db.update(users).set({ webCode: newId(4).slice(0, 7) }).where(eq(users.id, s.user.id)); break; } catch { /* duplicate code: retry */ }
    }
  }
  redirect("/account");
}
