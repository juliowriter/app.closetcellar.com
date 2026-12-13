import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { affiliates, clients, packages, projects, quoteEvents, quotes } from "./db/schema";
import { emailLayout, esc, sendEmail } from "./email";
import { parseJson } from "@/lib/json";
import { commissionFor, displayName, isEarningStatus, normCode, referralStage } from "@/domain/affiliate";
import { money } from "@/lib/format";
import { AFFILIATE_COPY } from "@/i18n/quote-copy";
import type { Lang } from "@/domain/types";

export type AffiliateRow = typeof affiliates.$inferSelect;

export function normAffiliate(a: AffiliateRow): AffiliateRow {
  return { ...a, commissionFixed: parseJson<Record<string, number>>(a.commissionFixed, {}), active: !!a.active };
}

export const affiliateStatusUrl = (a: Pick<AffiliateRow, "publicUid">) => `${process.env.APP_URL}/r/${a.publicUid}`;
export const affiliateEstimateUrl = (a: Pick<AffiliateRow, "code">) => `${process.env.APP_URL}/start?a=${a.code}`;

export async function getAffiliate(id: number) {
  const [a] = await db.select().from(affiliates).where(eq(affiliates.id, id));
  return a ? normAffiliate(a) : null;
}

/** Active affiliate for a code from a link, cookie or form; null if unknown or inactive. */
export async function activeAffiliateByCode(code: unknown) {
  const c = normCode(code);
  if (!c) return null;
  const [a] = await db.select().from(affiliates).where(and(eq(affiliates.code, c), eq(affiliates.active, true)));
  return a ? normAffiliate(a) : null;
}

export async function listAffiliates() {
  return (await db.select().from(affiliates).orderBy(affiliates.name)).map(normAffiliate);
}

/** Total the commission is based on: the accepted quote version, else the latest version. */
async function commissionBaseTotal(projectId: number): Promise<number | null> {
  const rows = await db.select({ total: quotes.total, acceptedAt: quotes.acceptedAt }).from(quotes)
    .where(eq(quotes.projectId, projectId)).orderBy(desc(quotes.version));
  const q = rows.find((r) => r.acceptedAt) ?? rows[0];
  return q ? Number(q.total) : null;
}

export interface Referral {
  projectId: number; clientName: string; createdAt: Date; status: string; stage: ReturnType<typeof referralStage>;
  packageId: number | null; packageName: string | null; total: number | null;
  commission: number; earned: boolean; earnedAt: Date | null; paidAt: Date | null;
}

/** Every project referred by these affiliates, newest first, with the live (estimated) or earned commission. */
export async function referrals(affiliateIds: number[]): Promise<Map<number, Referral[]>> {
  const out = new Map<number, Referral[]>();
  if (affiliateIds.length === 0) return out;
  const affs = new Map((await db.select().from(affiliates).where(inArray(affiliates.id, affiliateIds))).map((a) => [a.id, normAffiliate(a)]));
  const rows = await db.select({ p: projects, client: clients.name, pkg: packages.name }).from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId)).leftJoin(packages, eq(packages.id, projects.packageId))
    .where(inArray(projects.affiliateId, affiliateIds)).orderBy(desc(projects.createdAt));
  const ids = rows.map((r) => r.p.id);
  const qs = ids.length ? await db.select({ projectId: quotes.projectId, version: quotes.version, total: quotes.total, acceptedAt: quotes.acceptedAt })
    .from(quotes).where(inArray(quotes.projectId, ids)).orderBy(desc(quotes.version)) : [];
  const totals = new Map<number, number>();
  for (const id of ids) {
    const mine = qs.filter((q) => q.projectId === id);
    const q = mine.find((r) => r.acceptedAt) ?? mine[0];
    if (q) totals.set(id, Number(q.total));
  }
  for (const { p, client, pkg } of rows) {
    const a = affs.get(p.affiliateId!);
    if (!a) continue;
    const total = totals.get(p.id) ?? null;
    const earned = p.affiliateEarnedAt != null && p.affiliateCommission != null;
    const commission = earned ? Number(p.affiliateCommission) : p.status === "lost" ? 0 : commissionFor(a, { total: total ?? 0, packageId: p.packageId });
    const list = out.get(a.id) ?? [];
    list.push({
      projectId: p.id, clientName: client, createdAt: p.createdAt, status: p.status, stage: referralStage(p),
      packageId: p.packageId, packageName: pkg, total, commission, earned, earnedAt: p.affiliateEarnedAt, paidAt: p.affiliatePaidAt,
    });
    out.set(a.id, list);
  }
  return out;
}

export function referralTotals(list: Referral[]) {
  let estimated = 0, earned = 0, paid = 0;
  for (const r of list) {
    if (r.paidAt) paid += r.commission;
    else if (r.earned) earned += r.commission;
    else if (r.stage !== "lost") estimated += r.commission;
  }
  return { count: list.length, estimated, earned, paid };
}

async function emailAffiliate(a: AffiliateRow, subject: string, body: string, projectId: number) {
  if (!a.email) return;
  const c = AFFILIATE_COPY[a.language as Lang];
  await sendEmail(a.email, subject, emailLayout(`<p>${body}</p>`, { href: affiliateStatusUrl(a), label: c.cta }), projectId)
    .catch((e) => console.error("[affiliate] email failed", e));
}

/** "New referral" email (first name + last initial only). */
export async function notifyNewReferral(affiliateId: number, projectId: number, clientName: string) {
  const a = await getAffiliate(affiliateId);
  if (!a) return;
  const c = AFFILIATE_COPY[a.language as Lang];
  const who = esc(displayName(clientName));
  await emailAffiliate(a, c.newSubject(displayName(clientName)), c.newBody(esc(a.name.split(" ")[0]), who), projectId);
}

/**
 * Keeps the earned commission in step with the project status: earned (amount fixed) at Deposit paid or later,
 * cleared if the project goes back before being paid. Paid commissions are never changed.
 */
export async function syncCommission(projectId: number) {
  const [row] = await db.select({ p: projects, client: clients.name }).from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId)).where(eq(projects.id, projectId));
  if (!row?.p.affiliateId || row.p.affiliatePaidAt) return;
  const p = row.p;
  const earnedNow = p.affiliateEarnedAt != null;
  if (isEarningStatus(p.status) && !earnedNow) {
    const a = await getAffiliate(p.affiliateId!);
    if (!a) return;
    const amount = commissionFor(a, { total: (await commissionBaseTotal(p.id)) ?? 0, packageId: p.packageId });
    await db.update(projects).set({ affiliateCommission: amount, affiliateEarnedAt: new Date() }).where(eq(projects.id, p.id));
    // Email once per project and affiliate, even if the status goes back and forth.
    const sent = await db.select({ id: quoteEvents.id, data: quoteEvents.data }).from(quoteEvents)
      .where(and(eq(quoteEvents.projectId, p.id), eq(quoteEvents.type, "affiliate_earned")));
    const already = sent.some((e) => Number(parseJson<{ affiliateId?: number }>(e.data, {}).affiliateId) === a.id);
    await db.insert(quoteEvents).values({ projectId: p.id, type: "affiliate_earned", data: { affiliateId: a.id, amount } });
    if (amount > 0 && !already) {
      const c = AFFILIATE_COPY[a.language as Lang];
      const v = money(amount, a.language, true);
      await emailAffiliate(a, c.earnedSubject(v), c.earnedBody(esc(a.name.split(" ")[0]), esc(displayName(row.client)), v), p.id);
    }
  } else if (!isEarningStatus(p.status) && earnedNow) {
    await db.update(projects).set({ affiliateCommission: null, affiliateEarnedAt: null }).where(eq(projects.id, p.id));
  }
}
