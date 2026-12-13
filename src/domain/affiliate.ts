/** Affiliate rules (pure). */

export const AFFILIATE_CODE = /^[a-z0-9]{3}$/;
export const AFFILIATE_COOKIE = "cc_aff";
export const AFFILIATE_COOKIE_DAYS = 90;

/** Lowercased code if it looks valid, else null. */
export function normCode(v: unknown): string | null {
  const c = String(v ?? "").trim().toLowerCase();
  return AFFILIATE_CODE.test(c) ? c : null;
}

export interface CommissionTerms {
  commissionMode: "percent" | "fixed";
  commissionPct: number;
  commissionFixed?: Record<string, number> | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Commission for a project: % of the final quote total, or the fixed amount set for its package. */
export function commissionFor(t: CommissionTerms, p: { total: number; packageId: number | null }): number {
  if (t.commissionMode === "fixed") {
    const v = p.packageId == null ? 0 : Number(t.commissionFixed?.[String(p.packageId)] ?? 0);
    return Number.isFinite(v) && v > 0 ? round2(v) : 0;
  }
  const pct = Number(t.commissionPct) || 0;
  return pct > 0 && p.total > 0 ? round2((p.total * pct) / 100) : 0;
}

export const REFERRAL_STAGES = ["estimate", "visit", "accepted", "deposit_paid", "scheduled", "installed", "lost"] as const;
export type ReferralStage = (typeof REFERRAL_STAGES)[number];

export function referralStage(p: { status: string; visitRequestedAt?: Date | string | null }): ReferralStage {
  if (p.status === "draft" || p.status === "sent") return p.visitRequestedAt ? "visit" : "estimate";
  return (REFERRAL_STAGES as readonly string[]).includes(p.status) ? (p.status as ReferralStage) : "estimate";
}

/** Statuses at which the commission is earned. */
export const EARNING_STATUSES = ["deposit_paid", "scheduled", "installed"] as const;
export const isEarningStatus = (s: string) => (EARNING_STATUSES as readonly string[]).includes(s);

/** "Maria da Silva" → "Maria S." (privacy on the affiliate's page and emails). */
export function displayName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}
