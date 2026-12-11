"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Heart, RefreshCw, Trash2, Loader2, Sparkles, Download, BookmarkPlus, X, AlertCircle, Images } from "lucide-react";
import { requestRendersAction, regenerateAction, toggleFavoriteAction, deleteRenderingAction, saveToLibraryAction } from "@/server/actions/renders";
import { cn } from "@/lib/utils";

export interface RenderView {
  id: number; batchId: string; status: "queued" | "running" | "done" | "failed"; url: string; thumb: string; favorite: boolean;
  doorState: "open" | "closed"; aspect: "square" | "portrait"; error: string | null; inLibrary: boolean;
}

interface Props {
  projectId: number;
  renders: RenderView[];
  quota: { used: number; max: number; remaining: number; budgetLeft: number };
  /** Thumbnails of the door-closed / door-open photos (null = missing; with neither, a template is used). */
  closedUrl: string | null;
  openUrl: string | null;
  styleRef: { id: number; thumb: string } | null;
  consent: boolean;
  /** true = each rendering is door closed + door open (Admin → Rendering); false = door closed only. */
  pairMode: boolean;
}

export function RendersPanel({ projectId, renders, quota, closedUrl, openUrl, styleRef, consent, pairMode }: Props) {
  const t = useTranslations("renders");
  const router = useRouter();
  const [aspect, setAspect] = useState<"square" | "portrait">("square");
  const [labeled, setLabeled] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [view, setView] = useState<RenderView | null>(null);

  const active = renders.some((r) => r.status === "queued" || r.status === "running");
  useEffect(() => {
    if (!active) return;
    const h = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(h);
  }, [active, router]);

  const generate = () => start(async () => {
    setError(null);
    const r = await requestRendersAction(projectId, { aspect, labeled });
    if (!r.ok) setError(t(`errors.${r.error}`));
    router.refresh();
  });

  const act = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  const maxPick = Math.max(0, quota.remaining);
  // Pairs, newest first; closed before open inside a pair.
  const pairs = Object.values(renders.reduce<Record<string, RenderView[]>>((acc, r) => { (acc[r.batchId] ??= []).push(r); return acc; }, {}))
    .map((p) => p.sort((a, b) => (a.doorState === b.doorState ? 0 : a.doorState === "closed" ? -1 : 1)));

  return (
    <div className="space-y-5">
      <div className="card space-y-4 p-4">
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{t("title")}</p>
          <p className="text-muted">{t("help")}</p>
          <p className="text-xs text-muted">{t("quota", { used: quota.used, max: quota.max })}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {([["closed", closedUrl], ["open", openUrl]] as const).map(([d, url]) => (
            <div key={d}>
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" />
              ) : <div className="grid aspect-[4/3] w-full place-items-center rounded-xl bg-cream p-2 text-center text-xs text-muted">{closedUrl || openUrl ? t("usesOtherPhoto") : t("usesTemplate")}</div>}
              <p className="mt-1 text-xs text-muted">{t(`doorState.${d}`)}</p>
            </div>
          ))}
        </div>
        {!closedUrl && !openUrl && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{t("templateNote")} <Link className="underline" href={`/projects/${projectId}/photos`}>{t("addPhoto")}</Link></p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="label">{t("format")}</span>
            <div className="flex gap-1.5">
              {(["square", "portrait"] as const).map((a) => <button key={a} type="button" onClick={() => setAspect(a)} className={cn("chip px-3 py-1.5 text-sm", aspect === a && "chip-on")}>{t(`aspect.${a}`)}</button>)}
            </div>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={labeled} onChange={(e) => setLabeled(e.target.checked)} className="size-5 accent-wine-600" />{t("label")}</label>

        <div className="flex items-center gap-3 rounded-xl bg-cream p-3 text-sm">
          {styleRef ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={styleRef.thumb} alt="" className="size-12 rounded-lg object-cover" />
              <span className="flex-1">{t("styleOn")}</span>
              <Link href={`/library?project=${projectId}`} className="text-wine-600 underline">{t("change")}</Link>
            </>
          ) : (
            <>
              <Images className="size-5 text-muted" />
              <span className="flex-1 text-muted">{t("styleOff")}</span>
              <Link href={`/library?project=${projectId}`} className="text-wine-600 underline">{t("pickStyle")}</Link>
            </>
          )}
        </div>

        {error && <p className="flex items-center gap-2 text-sm text-red-700"><AlertCircle className="size-4" />{error}</p>}
        <button type="button" onClick={generate} disabled={pending || maxPick === 0} className="btn-gold w-full py-3 text-base">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
          {maxPick === 0 ? t(quota.budgetLeft <= 0 ? "errors.monthly_cap" : "errors.project_max") : t(pairMode ? "generatePair" : "generateClosed")}
        </button>
      </div>

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}

      {pairs.map((pair) => (
        <div key={pair[0].batchId} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">{t(pair.length > 1 ? "pair" : "single")}</p>
            <div className="flex gap-1">
              {pair.every((r) => r.status === "done" || r.status === "failed") && (
                <IconBtn label={t("regenerate")} onClick={() => act(() => regenerateAction(pair[0].id))}><RefreshCw className="size-4" /></IconBtn>
              )}
              <IconBtn label={t("delete")} onClick={() => { if (confirm(t("confirmDelete"))) act(() => deleteRenderingAction(pair[0].id)); }}><Trash2 className="size-4" /></IconBtn>
            </div>
          </div>
        <div className={cn("grid gap-3", pair.length > 1 ? "grid-cols-2" : "max-w-sm grid-cols-1")}>
          {pair.map((r) => (
            <div key={r.id} className="card overflow-hidden">
              <div className={cn("relative w-full bg-cream", r.aspect === "portrait" ? "aspect-[4/5]" : "aspect-square")}>
                {r.status === "done" ? (
                  <button type="button" onClick={() => setView(r)} className="block size-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.thumb} alt="" className="size-full object-cover" />
                  </button>
                ) : r.status === "failed" ? (
                  <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-red-700"><div><AlertCircle className="mx-auto mb-2 size-6" />{t("failed")}<p className="mt-1 line-clamp-3 text-xs text-muted">{r.error}</p></div></div>
                ) : (
                  <div className="absolute inset-0 grid place-items-center text-sm text-muted"><div className="text-center"><Loader2 className="mx-auto mb-2 size-7 animate-spin text-gold-500" />{r.doorState === "open" && r.status === "queued" && pair.some((x) => x.doorState === "closed" && x.status !== "done") ? t("afterClosed") : t(r.status)}</div></div>
                )}
                {r.favorite && <Heart className="absolute left-2 top-2 size-6 fill-wine-600 text-white drop-shadow" />}
              </div>
              <div className="flex items-center gap-1 p-2">
                <span className="flex-1 truncate px-1 text-xs text-muted">{t(`doorState.${r.doorState}`)} · {t(`aspect.${r.aspect}`)}</span>
                {r.status === "done" && (
                  <>
                    <IconBtn label={t("favorite")} onClick={() => act(() => toggleFavoriteAction(r.id))}><Heart className={cn("size-4", r.favorite && "fill-wine-600 text-wine-600")} /></IconBtn>
                    <a href={`${r.url}&dl=closet-cellar-${r.id}.jpg`} className="grid size-9 place-items-center rounded-lg hover:bg-wine-50" aria-label={t("download")}><Download className="size-4" /></a>
                  </>
                )}
              </div>
              {r.status === "done" && r.favorite && !r.inLibrary && (
                <button type="button" disabled={!consent} title={consent ? "" : t("needConsent")}
                  onClick={() => start(async () => { const res = await saveToLibraryAction(r.id); setNotice(res.ok ? t("savedToLibrary") : t(`errors.${res.error}`)); router.refresh(); })}
                  className="flex w-full items-center justify-center gap-1.5 border-t border-line py-2 text-xs font-medium text-wine-700 disabled:text-muted">
                  <BookmarkPlus className="size-4" />{consent ? t("saveToLibrary") : t("needConsent")}
                </button>
              )}
            </div>
          ))}
        </div>
        </div>
      ))}

      {view && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3" onClick={() => setView(null)}>
          <button type="button" className="absolute right-3 top-3 grid size-10 place-items-center rounded-full bg-white/15 text-white" aria-label="Close"><X className="size-5" /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={view.url} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
        </div>
      )}
    </div>
  );
}

function IconBtn({ children, label, onClick }: { children: React.ReactNode; label: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} className="grid size-9 place-items-center rounded-lg hover:bg-wine-50">{children}</button>;
}
