import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { AlertTriangle } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { getProject, liveQuote, projectQuotes } from "@/server/projects";
import { setDiscountAction } from "@/server/actions/projects";
import { DiscountForm } from "@/components/project/discount-form";
import { money, num, dateFmt } from "@/lib/format";

export default async function QuoteStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  const [{ result: q, pkg, pricing }, versions, t, tw, locale] = await Promise.all([
    liveQuote(project, { admin: s.isAdmin }), projectQuotes(id), getTranslations("quote"), getTranslations("warnings"), getLocale(),
  ]);
  const unit = (u: string) => (u === "sqft" ? "sq ft" : u === "hour" ? "h" : "");
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {q.warnings.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            {q.warnings.map((w) => <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{tw.has(w) ? tw(w) : w}</p>)}
          </div>
        )}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-semibold">{pkg?.name ?? t("noPackage")}</p>
            <p className="text-sm text-muted">{t("bottles", { n: q.bottles })}</p>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-cream/60 text-left text-xs text-muted">
              <tr><th className="px-4 py-2 font-medium">{t("item")}</th><th className="px-2 py-2 text-right font-medium">{t("qty")}</th><th className="px-4 py-2 text-right font-medium">{t("price")}</th>{s.isAdmin && <th className="px-4 py-2 text-right font-medium">{t("cost")}</th>}</tr>
            </thead>
            <tbody className="divide-y divide-line">
              {q.lines.map((l, i) => (
                <tr key={i}>
                  <td className="px-4 py-2.5"><p className="font-medium">{l.name}</p><p className="text-xs text-muted">{t(`kind.${l.kind}`)}{l.detail ? ` · ${l.detail === "double" ? t("doubleDoor") : l.detail === "side_panel" ? t("sidePanel") : l.detail}` : ""}</p></td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-right text-muted">{num(l.qty, locale)} {unit(l.unit)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">{money(l.price, locale)}</td>
                  {s.isAdmin && <td className="whitespace-nowrap px-4 py-2.5 text-right text-muted">{l.cost == null ? "—" : money(l.cost, locale)}</td>}
                </tr>
              ))}
              {q.lines.length === 0 && <tr><td colSpan={4} className="px-4 py-6 text-center text-muted">{t("empty")}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex justify-between">
          <Link href={`/projects/${id}/options`} className="btn-ghost">{t("editOptions")}</Link>
          <Link href={`/projects/${id}/renders`} className="btn-primary">{t("next")}</Link>
        </div>
      </div>

      <aside className="space-y-4">
        <div className="card space-y-2 p-4 text-sm">
          <Row label={t("subtotal")} value={money(q.subtotal, locale)} />
          {q.discount > 0 && <Row label={t("discountLine", { pct: q.discountPct })} value={`− ${money(q.discount, locale)}`} />}
          {q.rounding !== 0 && <Row label={t("rounding")} value={money(q.rounding, locale, true)} muted />}
          {q.minimumAdjustment > 0 && <Row label={t("minimum", { min: money(pkg ? Number(pkg.minPrice) : 0, locale) })} value={`+ ${money(q.minimumAdjustment, locale)}`} />}
          <div className="flex items-baseline justify-between border-t border-line pt-2">
            <span className="font-semibold">{t("total")}</span><span className="font-serif text-3xl font-semibold text-wine-700">{money(q.total, locale)}</span>
          </div>
          <Row label={t("deposit", { pct: q.depositPct })} value={money(q.deposit, locale)} muted />
          {s.isAdmin && q.totalCost != null && (
            <div className="mt-2 space-y-1 rounded-xl bg-cream p-3">
              <Row label={t("totalCost")} value={money(q.totalCost, locale)} />
              <Row label={t("margin")} value={`${money(q.margin, locale)} (${q.total ? Math.round(((q.margin ?? 0) / q.total) * 100) : 0}%)`} />
            </div>
          )}
        </div>
        <div className="card p-4">
          <DiscountForm action={setDiscountAction.bind(null, id)} value={Number(project.discountPct)} max={pricing.maxDiscountPct} />
        </div>
        {versions.length > 0 && (
          <div className="card p-4 text-sm">
            <p className="mb-2 font-semibold">{t("versions")}</p>
            <ul className="space-y-1.5">
              {versions.map((v) => (
                <li key={v.id} className="flex justify-between gap-2">
                  <span>v{v.version} · {t(`source.${v.source}`)} · {dateFmt(v.createdAt, locale)}{v.acceptedAt ? ` · ${t("accepted")}` : ""}</span>
                  <span className="font-medium">{money(Number(v.total), locale)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return <div className={`flex justify-between gap-3 ${muted ? "text-muted" : ""}`}><span>{label}</span><span>{value}</span></div>;
}
