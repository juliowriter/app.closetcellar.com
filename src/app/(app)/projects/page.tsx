import Link from "next/link";
import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import { Camera, MapPin } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { listProjects } from "@/server/projects";
import { fileUrl } from "@/server/storage";
import { StatusBadge } from "@/components/project/status-badge";
import { money, dateFmt } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Projects" };
const FILTERS = ["all", "web", "visit", "draft", "sent", "accepted", "deposit_paid", "scheduled", "installed", "lost"] as const;

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const s = await requireSession();
  const { status = "all" } = await searchParams;
  const [rows, t, ts, tl, locale] = await Promise.all([listProjects(s, status), getTranslations("projects"), getTranslations("status"), getTranslations("location"), getLocale()]);
  return (
    <div>
      <div className="mb-4 flex items-end justify-between gap-3">
        <h1 className="h1">{t("title")}</h1>
        <Link href="/projects/new" className="btn-primary hidden sm:inline-flex">{t("new")}</Link>
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <Link key={f} href={f === "all" ? "/projects" : `/projects?status=${f}`} className={cn("chip shrink-0", status === f && "chip-on")}>
            {f === "all" ? t("all") : f === "web" || f === "visit" ? t(`badges.${f}`) : ts(f)}
          </Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="mb-4 text-muted">{t("empty")}</p>
          <Link href="/projects/new" className="btn-primary">{t("new")}</Link>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ project, client, thumbKey, lastTotal, seller }) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`} className="card flex gap-3 p-3 transition hover:border-wine-200">
                <div className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-cream">
                  {thumbKey ? <Image src={fileUrl(thumbKey)} alt="" fill sizes="80px" className="object-cover" unoptimized /> : <Camera className="absolute inset-0 m-auto size-6 text-muted" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate font-semibold">{client.name}</p>
                    <StatusBadge status={project.status} />
                  </div>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted"><MapPin className="size-3" />{tl(project.location)} · {dateFmt(project.updatedAt, locale)}</p>
                  <p className="mt-1.5 font-serif text-lg font-semibold text-wine-700">{lastTotal != null ? money(Number(lastTotal), locale) : <span className="font-sans text-xs font-normal text-muted">{t("noQuote")}</span>}</p>
                  {(project.source === "web" || project.visitRequestedAt || project.measurements?.estimated) && (
                    <p className="mt-1 flex flex-wrap gap-1">
                      {project.source === "web" && <span className="chip border-gold-300 bg-gold-50 py-0.5 text-[11px] text-gold-800">{t("badges.web")}</span>}
                      {project.visitRequestedAt && <span className="chip border-wine-200 bg-wine-50 py-0.5 text-[11px] text-wine-700">{t("badges.visit")}</span>}
                      {project.measurements?.estimated && <span className="chip py-0.5 text-[11px] text-muted">{t("badges.estimated")}</span>}
                    </p>
                  )}
                  {s.isAdmin && seller !== s.user.name && <p className="text-xs text-muted">{seller}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
