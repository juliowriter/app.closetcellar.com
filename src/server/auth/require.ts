import { notFound, redirect } from "next/navigation";
import { getSession, type Session } from "./session";

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** Admin pages: sellers get a 404. */
export async function requireAdmin(): Promise<Session> {
  const s = await requireSession();
  if (!s.isAdmin) notFound();
  return s;
}

/** For server actions: throw instead of redirect. */
export async function sessionOrThrow(): Promise<Session> {
  const s = await getSession();
  if (!s) throw new Error("unauthorized");
  return s;
}

export async function adminOrThrow(): Promise<Session> {
  const s = await sessionOrThrow();
  if (!s.isAdmin) throw new Error("forbidden");
  return s;
}
