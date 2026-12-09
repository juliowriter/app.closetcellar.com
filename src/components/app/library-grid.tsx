"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { X, Check } from "lucide-react";
import { setStyleRefAction } from "@/server/actions/projects";
import { cn } from "@/lib/utils";

export interface LibItem { id: number; url: string; thumb: string; kind: "real" | "concept"; title: string; location?: string; woodId?: number | null; woodName?: string; rackFinish?: string; packageCode?: string }

export function LibraryGrid({ items, project, packages }: { items: LibItem[]; project: { id: number; name: string; styleRefId: number | null } | null; packages: { code: string; name: string }[] }) {
  const t = useTranslations("library");
  const tl = useTranslations("location");
  const router = useRouter();
  const [f, setF] = useState<{ kind?: string; location?: string; wood?: string; finish?: string; pkg?: string }>({});
  const [view, setView] = useState<LibItem | null>(null);
  const [pending, start] = useTransition();

  const uniq = (xs: (string | undefined)[]) => Array.from(new Set(xs.filter(Boolean) as string[])).sort();
  const locations = uniq(items.map((i) => i.location));
  const woods = uniq(items.map((i) => i.woodName));
  const finishes = uniq(items.map((i) => i.rackFinish));
  const shown = useMemo(() => items.filter((i) =>
    (!f.kind || i.kind === f.kind) && (!f.location || i.location === f.location) && (!f.wood || i.woodName === f.wood) &&
    (!f.finish || i.rackFinish === f.finish) && (!f.pkg || i.packageCode === f.pkg)), [items, f]);

  const applyStyle = (id: number | null) => project && start(async () => {
    await setStyleRefAction(project.id, id);
    router.push(`/projects/${project.id}/renders`);
  });

  const filter = (k: keyof typeof f, label: string, values: { v: string; l: string }[]) => values.length ? (
    <select key={k} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value || undefined })} className="input w-auto py-1.5 text-sm" aria-label={label}>
      <option value="">{label}</option>
      {values.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}
    </select>
  ) : null;

  return (
    <div className="space-y-4">
      {project && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-gold-300/30 p-3 text-sm">
          <span>{t("pickingFor", { name: project.name })}</span>
          {project.styleRefId && <button type="button" onClick={() => applyStyle(null)} className="text-wine-700 underline">{t("clearStyle")}</button>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {filter("kind", t("allTypes"), [{ v: "real", l: t("real") }, { v: "concept", l: t("concept") }])}
        {filter("location", t("allLocations"), locations.map((l) => ({ v: l, l: tl.has(l) ? tl(l) : l })))}
        {filter("wood", t("allWoods"), woods.map((w) => ({ v: w, l: w })))}
        {filter("finish", t("allFinishes"), finishes.map((w) => ({ v: w, l: w })))}
        {filter("pkg", t("allPackages"), packages.map((p) => ({ v: p.code, l: p.name })))}
      </div>
      {shown.length === 0 ? <p className="card p-8 text-center text-muted">{t("empty")}</p> : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((i) => (
            <button key={i.id} type="button" onClick={() => setView(i)} className={cn("group relative aspect-square overflow-hidden rounded-2xl bg-white", project?.styleRefId === i.id && "ring-4 ring-gold-500")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.thumb} alt={i.title} className="size-full object-cover transition group-hover:scale-[1.02]" loading="lazy" />
              <span className={cn("absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide", i.kind === "real" ? "bg-emerald-600 text-white" : "bg-black/60 text-white")}>{t(i.kind)}</span>
              {project?.styleRefId === i.id && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-gold-500 text-white"><Check className="size-4" /></span>}
            </button>
          ))}
        </div>
      )}
      {view && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95" onClick={() => setView(null)}>
          <div className="flex items-center justify-between gap-3 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold uppercase", view.kind === "real" ? "bg-emerald-600" : "bg-white/20")}>{t(view.kind)}</span>
            <div className="flex items-center gap-2">
              {project && <button type="button" disabled={pending} onClick={() => applyStyle(view.id)} className="btn-gold">{t("useAsStyle")}</button>}
              <button type="button" onClick={() => setView(null)} className="grid size-10 place-items-center rounded-full bg-white/15" aria-label="Close"><X className="size-5" /></button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={view.url} alt={view.title} className="max-h-full max-w-full rounded-lg object-contain" />
          </div>
          <p className="p-3 text-center text-sm text-white/70">{[view.title, view.location && (tl.has(view.location) ? tl(view.location) : view.location), view.woodName, view.rackFinish].filter(Boolean).join(" · ")}</p>
        </div>
      )}
    </div>
  );
}
