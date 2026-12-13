import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ChevronLeft, Wine } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { getProject, liveQuote, projectPhotos } from "@/server/projects";
import { latestQuote } from "@/server/quotes";
import { Stepper } from "@/components/project/stepper";
import { StatusBadge } from "@/components/project/status-badge";
import { money } from "@/lib/format";
import { getAffiliate } from "@/server/affiliates";

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project, client } = await getProject(id, s);
  const [{ result }, photos, last, t, locale] = await Promise.all([
    liveQuote(project, { admin: s.isAdmin }), projectPhotos(id), latestQuote(id), getTranslations("project"), getLocale(),
  ]);
  const affiliate = project.affiliateId ? await getAffiliate(project.affiliateId) : null;
  const m = project.measurements ?? {};
  const sel = project.selections ?? {};
  const done = {
    client: true,
    photos: photos.some((p) => p.shotType === "door"),
    measurements: !!(m.widthIn && m.depthIn && m.heightIn),
    package: !!project.packageId,
    options: !!(sel.rackId || sel.woodSidesId || sel.doorId),
    quote: !!last,
    renders: false,
    send: !!last?.sentAt,
  };
  const changed = last && Number(last.total) !== result.total;
  return (
    <div className="pb-16">
      <div className="mb-3 flex items-center gap-2">
        <Link href="/projects" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-wine-50" aria-label="Back"><ChevronLeft className="size-5" /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-2xl font-semibold text-wine-900">{client.name}</h1>
          {affiliate && (s.isAdmin
            ? <Link href={`/admin/affiliates/${affiliate.id}`} className="text-xs text-muted hover:text-wine-700">{t("referredBy", { name: affiliate.name })}</Link>
            : <p className="text-xs text-muted">{t("referredBy", { name: affiliate.name })}</p>)}
        </div>
        <StatusBadge status={project.status} />
      </div>
      <Stepper projectId={id} done={done} />
      <div className="mt-3">{children}</div>
      <div className="no-print fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 border-t border-line bg-white/95 backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <div className="flex items-center gap-2 text-sm text-muted"><Wine className="size-4 text-gold-500" />{result.bottles > 0 ? t("bottles", { n: result.bottles }) : t("noRacks")}</div>
          <div className="text-right">
            <p className="font-serif text-2xl font-semibold leading-none text-wine-700">{money(result.total, locale)}</p>
            {changed && <p className="text-[11px] text-amber-700">{t("changedSince", { v: last!.version })}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
