import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { listPackages } from "@/server/catalog";
import { affiliateEstimateUrl, affiliateStatusUrl, getAffiliate, referrals, referralTotals } from "@/server/affiliates";
import { regenerateAffiliateUidAction, saveAffiliateAction, setCommissionPaidAction } from "@/server/actions/affiliates";
import { AffiliateForm } from "@/components/admin/affiliate-form";
import { CopyLink } from "@/components/ui/copy-link";
import { StatusBadge } from "@/components/project/status-badge";
import { Submit } from "@/components/ui/submit";
import { dateFmt, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export default async function AffiliatePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const a = await getAffiliate(id);
  if (!a) notFound();
  const [pkgs, refs, t, locale] = await Promise.all([listPackages(true), referrals([id]), getTranslations("admin.affiliates"), getLocale()]);
  const list = refs.get(id) ?? [];
  const tot = referralTotals(list);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-2">
        <span className="chip px-2 py-0.5 font-mono text-sm">{a.code}</span>
        <h1 className="h1">{a.name}</h1>
        {!a.active && <span className="text-sm text-muted">({t("inactive")})</span>}
      </div>

      <section className="grid gap-3 sm:grid-cols-4">
        {([["referrals", String(tot.count)], ["estimated", money(tot.estimated, locale)], ["earned", money(tot.earned, locale)], ["paid", money(tot.paid, locale)]] as const).map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-muted">{t(`totals.${k}`)}</p><p className="font-serif text-2xl font-semibold text-wine-800">{v}</p></div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("referralsTitle")}</h2>
        {list.length === 0 ? <p className="card p-5 text-muted">{t("noReferrals")}</p> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream/60 text-left text-xs text-muted">
                <tr><th className="px-4 py-2">{t("col.client")}</th><th className="px-2 py-2">{t("col.date")}</th><th className="px-2 py-2">{t("col.package")}</th><th className="px-2 py-2">{t("col.status")}</th>
                  <th className="px-2 py-2 text-right">{t("col.total")}</th><th className="px-2 py-2 text-right">{t("col.commission")}</th><th className="px-4 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((r) => (
                  <tr key={r.projectId}>
                    <td className="px-4 py-2.5"><Link href={`/projects/${r.projectId}/send`} className="font-medium text-wine-700 hover:underline">{r.clientName}</Link>
                      {r.stage === "visit" && <span className="ml-1 text-xs text-muted">· {t("visit")}</span>}</td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-muted">{dateFmt(r.createdAt, locale)}</td>
                    <td className="px-2 py-2.5">{r.packageName ?? "—"}</td>
                    <td className="px-2 py-2.5"><StatusBadge status={r.status as never} /></td>
                    <td className="whitespace-nowrap px-2 py-2.5 text-right">{r.total == null ? "—" : money(r.total, locale)}</td>
                    <td className={cn("whitespace-nowrap px-2 py-2.5 text-right", !r.earned && "text-muted")}>
                      {r.stage === "lost" && !r.earned ? "—" : money(r.commission, locale, true)}
                      <span className="block text-[11px]">{r.paidAt ? t("paidOn", { d: dateFmt(r.paidAt, locale) }) : r.earned ? t("earnedOn", { d: dateFmt(r.earnedAt, locale) }) : r.stage === "lost" ? "" : t("estimatedShort")}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {r.earned && (
                        <form action={setCommissionPaidAction.bind(null, r.projectId, !r.paidAt)}>
                          <Submit variant="ghost" className="px-3 py-1.5 text-xs">{r.paidAt ? t("unmarkPaid") : t("markPaid")}</Submit>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint">{t("earnHelp")}</p>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="card space-y-2 p-5">
          <p className="font-semibold">{t("estimateLink")}</p>
          <p className="hint">{t("estimateLinkHelp")}</p>
          <CopyLink url={affiliateEstimateUrl(a)} />
        </div>
        <div className="card space-y-2 p-5">
          <p className="font-semibold">{t("statusLink")}</p>
          <p className="hint">{t("statusLinkHelp")}</p>
          <CopyLink url={affiliateStatusUrl(a)} />
          <form action={regenerateAffiliateUidAction.bind(null, id)}><Submit variant="ghost" className="text-xs">{t("newStatusLink")}</Submit></form>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("details")}</h2>
        <AffiliateForm action={saveAffiliateAction.bind(null, id)} packages={pkgs.map((p) => ({ id: p.id, name: p.name }))}
          value={{ name: a.name, code: a.code, email: a.email, phone: a.phone, language: a.language, active: a.active, commissionMode: a.commissionMode,
            commissionPct: Number(a.commissionPct), commissionFixed: a.commissionFixed ?? {}, notes: a.notes }} />
      </section>
    </div>
  );
}
