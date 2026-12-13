import Link from "next/link";
import { Plus } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { listAffiliates, referrals, referralTotals } from "@/server/affiliates";
import { money } from "@/lib/format";

export default async function AffiliatesAdmin() {
  await requireAdmin();
  const [affs, t, locale] = await Promise.all([listAffiliates(), getTranslations("admin.affiliates"), getLocale()]);
  const refs = await referrals(affs.map((a) => a.id));
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="h1">{t("title")}</h1>
        <Link href="/admin/affiliates/new" className="btn-primary"><Plus className="size-4" />{t("new")}</Link>
      </div>
      {affs.length === 0 ? <p className="card p-5 text-muted">{t("empty")}</p> : (
        <ul className="card divide-y divide-line">
          {affs.map((a) => {
            const tot = referralTotals(refs.get(a.id) ?? []);
            return (
              <li key={a.id}><Link href={`/admin/affiliates/${a.id}`} className="flex flex-wrap items-center justify-between gap-2 p-4 hover:bg-cream/50">
                <span className="flex items-center gap-2 font-medium">
                  <span className="chip px-2 py-0.5 font-mono text-xs">{a.code}</span>{a.name}
                  {!a.active && <span className="text-xs text-muted">({t("inactive")})</span>}
                </span>
                <span className="text-sm text-muted">
                  {t("listLine", { n: tot.count, earned: money(tot.earned, locale), paid: money(tot.paid, locale) })}
                </span>
              </Link></li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
