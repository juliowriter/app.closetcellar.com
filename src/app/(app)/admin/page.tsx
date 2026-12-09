import Link from "next/link";
import { and, count, eq, isNull, sql } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { db } from "@/server/db";
import { catalogItems, projects, quotes } from "@/server/db/schema";
import { monthSpendUsd } from "@/server/renders";
import { getSettings } from "@/server/settings";
import { money } from "@/lib/format";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  await requireAdmin();
  const [t, locale, spend, { render }, byStatus, [placeholders], [accepted]] = await Promise.all([
    getTranslations("admin"), getLocale(), monthSpendUsd(), getSettings(),
    db.select({ status: projects.status, n: count() }).from(projects).groupBy(projects.status),
    db.select({ n: count() }).from(catalogItems).where(and(eq(catalogItems.placeholder, true), isNull(catalogItems.deletedAt))),
    db.select({ total: sql<string>`COALESCE(SUM(${quotes.total}),0)` }).from(quotes).where(sql`${quotes.acceptedAt} IS NOT NULL`),
  ]);
  const ts = await getTranslations("status");
  return (
    <div className="space-y-4">
      <h1 className="h1">{t("title")}</h1>
      {placeholders.n > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("placeholderWarning", { n: placeholders.n })} <Link href="/admin/catalog?placeholder=1" className="underline">{t("review")}</Link></p>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("renderSpend")} value={`$${spend.toFixed(2)} / $${render.monthlyCapUsd}`} />
        <Stat label={t("acceptedTotal")} value={money(Number(accepted?.total ?? 0), locale)} />
        <Stat label={t("projects")} value={String(byStatus.reduce((n, r) => n + r.n, 0))} />
      </div>
      <div className="card flex flex-wrap gap-2 p-4">
        {byStatus.map((r) => <Link key={r.status} href={`/projects?status=${r.status}`} className="chip">{ts(r.status)}: {r.n}</Link>)}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="card p-4"><p className="text-sm text-muted">{label}</p><p className="font-serif text-2xl font-semibold text-wine-700">{value}</p></div>;
}
