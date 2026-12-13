"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db } from "../db";
import { affiliates, projects, LANGS } from "../db/schema";
import { adminOrThrow } from "../auth/require";
import { newSlug } from "../ids";
import { getAffiliate, syncCommission } from "../affiliates";
import { normCode } from "@/domain/affiliate";
import type { AdminState } from "./admin";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: string) => { const n = Number(v.replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };

function fromForm(fd: FormData) {
  const code = normCode(str(fd, "code"));
  const name = str(fd, "name").slice(0, 160);
  if (!name) return { error: "name_required" } as const;
  if (!code) return { error: "code_invalid" } as const;
  const email = str(fd, "email").slice(0, 190) || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "email_invalid" } as const;
  const language = (LANGS as readonly string[]).includes(str(fd, "language")) ? (str(fd, "language") as (typeof LANGS)[number]) : "en";
  const commissionMode = str(fd, "commissionMode") === "fixed" ? "fixed" as const : "percent" as const;
  const pct = Math.min(100, num(str(fd, "commissionPct")));
  const fixed: Record<string, number> = {};
  for (const [k, v] of fd.entries()) {
    const m = /^fixed_(\d+)$/.exec(k);
    if (m && String(v).trim() !== "") fixed[m[1]] = num(String(v));
  }
  return {
    values: {
      code, name, email, phone: str(fd, "phone").slice(0, 40) || null, language, commissionMode, commissionPct: pct, commissionFixed: fixed,
      notes: str(fd, "notes").slice(0, 5000) || null, active: fd.get("active") === "on",
    },
  };
}

async function codeTaken(code: string, exceptId?: number) {
  const [r] = await db.select({ id: affiliates.id }).from(affiliates)
    .where(exceptId ? and(eq(affiliates.code, code), ne(affiliates.id, exceptId)) : eq(affiliates.code, code));
  return !!r;
}

export async function createAffiliateAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const f = fromForm(fd);
  if ("error" in f) return { error: f.error };
  if (await codeTaken(f.values.code)) return { error: "code_taken" };
  const [r] = await db.insert(affiliates).values({ ...f.values, publicUid: newSlug(22) }).$returningId();
  revalidatePath("/admin/affiliates");
  redirect(`/admin/affiliates/${r.id}`);
}

export async function saveAffiliateAction(id: number, _: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const f = fromForm(fd);
  if ("error" in f) return { error: f.error };
  if (await codeTaken(f.values.code, id)) return { error: "code_taken" };
  await db.update(affiliates).set(f.values).where(eq(affiliates.id, id));
  revalidatePath("/admin/affiliates");
  revalidatePath(`/admin/affiliates/${id}`);
  return { ok: true };
}

/** New status-page link; the old one stops working. */
export async function regenerateAffiliateUidAction(id: number) {
  await adminOrThrow();
  await db.update(affiliates).set({ publicUid: newSlug(22) }).where(eq(affiliates.id, id));
  revalidatePath(`/admin/affiliates/${id}`);
}

export async function setCommissionPaidAction(projectId: number, paid: boolean) {
  await adminOrThrow();
  const [p] = await db.select({ affiliateId: projects.affiliateId, earned: projects.affiliateEarnedAt }).from(projects).where(eq(projects.id, projectId));
  if (!p?.affiliateId || (paid && !p.earned)) return;
  await db.update(projects).set({ affiliatePaidAt: paid ? new Date() : null }).where(eq(projects.id, projectId));
  revalidatePath(`/admin/affiliates/${p.affiliateId}`);
  revalidatePath("/admin/affiliates");
}

/** Admin sets or changes the affiliate on a project (e.g. referral mentioned by phone). Paid commissions lock it. */
export async function setProjectAffiliateAction(projectId: number, _: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const v = Number(str(fd, "affiliateId"));
  const affiliateId = v > 0 ? v : null;
  if (affiliateId && !(await getAffiliate(affiliateId))) return { error: "not_found" };
  const [p] = await db.select({ affiliateId: projects.affiliateId, paid: projects.affiliatePaidAt }).from(projects).where(eq(projects.id, projectId));
  if (!p) return { error: "not_found" };
  if (p.paid && p.affiliateId !== affiliateId) return { error: "commission_paid" };
  if (p.affiliateId !== affiliateId) {
    await db.update(projects).set({ affiliateId, affiliateCommission: null, affiliateEarnedAt: null }).where(eq(projects.id, projectId));
    await syncCommission(projectId);
  }
  revalidatePath(`/projects/${projectId}`, "layout");
  return { ok: true };
}
