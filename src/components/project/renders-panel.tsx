"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Heart, RefreshCw, Trash2, Loader2, Sparkles, Download, BookmarkPlus, X, AlertCircle, Images } from "lucide-react";
import { requestRendersAction, regenerateAction, toggleFavoriteAction, deleteRenderingAction, saveToLibraryAction } from "@/server/actions/renders";
import { cn } from "@/lib/utils";

export interface RenderView {
  id: number; status: "queued" | "running" | "done" | "failed"; url: string; thumb: string; favorite: boolean;
  doorState: "open" | "closed"; aspect: "square" | "portrait"; error: string | null; inLibrary: boolean;
}

interface Props {
  projectId: number;
  renders: RenderView[];
  quota: { used: number; max: number; remaining: number; budgetLeft: number };
  hasDoor: boolean;
  doorUrl: string | null;
  styleRef: { id: number; thumb: string } | null;
  consent: boolean;
}

export function RendersPanel({ projectId, renders, quota, hasDoor, doorUrl, styleRef, consent }: Props) {
  const t = useTranslations("renders");
  const router = useRouter();
  const [count, setCount] = useState(Math.min(2, Math.max(1, quota.remaining)));
  const [doorState, setDoorState] = useState<"open" | "closed">("closed");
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
    const r = await requestRendersAction(projectId, { count, doorState, aspect, labeled });
    if (!r.ok) setError(t(`errors.${r.error}`));
    router.refresh();
  });

  const act = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  const maxPick = Math.max(0, Math.min(5, quota.remaining));

  return (
    <div className="space-y-5">
      <div className="card space-y-4 p-4">
        <div className="flex gap-4">
          {doorUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={doorUrl} alt="" className="size-24 shrink-0 rounded-xl object-cover" />
          ) : <div className="grid size-24 shrink-0 place-items-center rounded-xl bg-cream text-center text-xs text-muted">{t("noDoor")}</div>}
          <div className="min-w-0 flex-1 space-y-2 text-sm">
            <p className="font-semibold">{t("title")}</p>
            <p className="text-muted">{t("help")}</p>
            <p className="text-xs text-muted">{t("quota", { used: quota.used, max: quota.max })}</p>
          </div>
        </div>

        <div>
          <span className="label">{t("count")}</span>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" disabled={n > maxPick} onClick={() => setCount(n)} className={cn("chip size-10 justify-center text-sm disabled:opacity-30", count === n && "chip-on")}>{n}</button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="label">{t("door")}</span>
            <div className="flex gap-1.5">
              {(["closed", "open"] as const).map((d) => <button key={d} type="button" onClick={() => setDoorState(d)} className={cn("chip px-3 py-1.5 text-sm", doorState === d && "chip-on")}>{t(`doorState.${d}`)}</button>)}
            </div>
          </div>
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
        <button type="button" onClick={generate} disabled={pending || !hasDoor || maxPick === 0} className="btn-gold w-full py-3 text-base">
          {pending ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
          {maxPick === 0 ? t(quota.budgetLeft <= 0 ? "errors.monthly_cap" : "errors.project_max") : t("generate", { n: count })}
        </button>
      </div>

      {notice && <p className="text-sm text-emerald-700">{notice}</p>}

      {renders.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {renders.map((r) => (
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
                  <div className="absolute inset-0 grid place-items-center text-sm text-muted"><div className="text-center"><Loader2 className="mx-auto mb-2 size-7 animate-spin text-gold-500" />{t(r.status)}</div></div>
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
                {(r.status === "done" || r.status === "failed") && (
                  <IconBtn label={t("regenerate")} onClick={() => act(() => regenerateAction(r.id))}><RefreshCw className="size-4" /></IconBtn>
                )}
                <IconBtn label={t("delete")} onClick={() => { if (confirm(t("confirmDelete"))) act(() => deleteRenderingAction(r.id)); }}><Trash2 className="size-4" /></IconBtn>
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
      )}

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
