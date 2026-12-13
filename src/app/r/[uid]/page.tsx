import Image from "next/image";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/server/db";
import { affiliates } from "@/server/db/schema";
import { hit } from "@/server/rate-limit";
import { requestMeta } from "@/server/request";
import { affiliateEstimateUrl, normAffiliate, referrals, referralTotals } from "@/server/affiliates";
import { displayName } from "@/domain/affiliate";
import { AFFILIATE_COPY } from "@/i18n/quote-copy";
import { LOCALE_NAMES } from "@/i18n/locales";
import { Flag } from "@/components/ui/flag";
import { CopyButton } from "@/components/affiliate/copy-button";
import { dateFmt, money } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Lang } from "@/domain/types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Closet Cellar · Referrals", robots: { index: false, follow: false } };

const STAGE_COLORS: Record<string, string> = {
  estimate: "bg-sky-50 text-sky-800", visit: "bg-amber-50 text-amber-800", accepted: "bg-emerald-50 text-emerald-800",
  deposit_paid: "bg-emerald-100 text-emerald-900", scheduled: "bg-emerald-100 text-emerald-900", installed: "bg-wine-50 text-wine-700", lost: "bg-stone-100 text-stone-500",
};

/** Affiliate's private status page: first name + last initial, date, stage and commission only. */
export default async function AffiliateStatus({ params, searchParams }: { params: Promise<{ uid: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ uid }, sp, { ip }] = await Promise.all([params, searchParams, requestMeta()]);
  if (!(await hit(`r:ip:${ip}`, 300, 3600))) notFound();
  if (!/^[\w-]{10,32}$/.test(uid)) notFound();
  const [row] = await db.select().from(affiliates).where(eq(affiliates.publicUid, uid));
  if (!row || !row.active) notFound();
  const a = normAffiliate(row);
  const lang: Lang = sp.lang === "en" || sp.lang === "pt" || sp.lang === "es" ? sp.lang : (a.language as Lang);
  const c = AFFILIATE_COPY[lang];
  const list = (await referrals([a.id])).get(a.id) ?? [];
  const tot = referralTotals(list);
  const link = affiliateEstimateUrl(a);
  const m = (v: number) => money(v, lang, true);

  return (
    <main lang={lang} className="mx-auto max-w-2xl px-4 pb-16 pt-5">
      <header className="mb-6 flex items-center justify-between gap-4">
        <Image src="/logo.png" alt="Closet Cellar" width={150} height={72} priority />
        <nav className="flex gap-1">
          {(["en", "pt", "es"] as const).map((l) => (
            <a key={l} href={`/r/${uid}?lang=${l}`} title={LOCALE_NAMES[l]} aria-label={LOCALE_NAMES[l]} aria-current={l === lang ? "true" : undefined}
              className={l === lang ? "chip chip-on px-2 py-1.5" : "chip px-2 py-1.5 opacity-60 hover:opacity-100"}><Flag locale={l} /></a>
          ))}
        </nav>
      </header>

      <h1 className="font-serif text-3xl font-semibold text-wine-900">{c.hi(a.name.split(" ")[0])}</h1>
      <p className="mt-1 text-muted">{c.intro}</p>

      <section className="card mt-5 space-y-2 p-5">
        <p className="font-semibold">{c.yourLink}</p>
        <div className="flex gap-2">
          <input readOnly value={link} className="input font-mono text-sm" />
          <CopyButton text={link} label={c.copy} done={c.copied} />
        </div>
        <p className="hint">{c.linkHelp}</p>
      </section>

      <section className="mt-5 grid grid-cols-3 gap-3">
        {([[c.referrals, String(tot.count)], [c.earned, m(tot.earned)], [c.paid, m(tot.paid)]] as const).map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-xs text-muted">{k}</p><p className="font-serif text-xl font-semibold text-wine-800 sm:text-2xl">{v}</p></div>
        ))}
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold">{c.title}</h2>
        {list.length === 0 ? <p className="card p-5 text-muted">{c.none}</p> : (
          <ul className="card divide-y divide-line">
            {list.map((r) => (
              <li key={r.projectId} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{displayName(r.clientName)}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {dateFmt(r.createdAt, lang)}
                    <span className={cn("rounded-full px-2 py-0.5 font-medium", STAGE_COLORS[r.stage])}>{c.stages[r.stage]}</span>
                  </p>
                </div>
                <p className={cn("shrink-0 text-right text-sm", r.paidAt ? "font-semibold text-emerald-800" : r.earned ? "font-semibold text-wine-800" : "text-muted")}>
                  {r.stage === "lost" && !r.earned ? "—" : r.paidAt ? c.paidV(m(r.commission)) : r.earned ? c.earnedV(m(r.commission)) : c.estimated(m(r.commission))}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="hint mt-3">{c.note}</p>
      </section>
    </main>
  );
}
