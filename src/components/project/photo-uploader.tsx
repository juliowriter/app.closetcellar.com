"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Camera, Loader2, Trash2, Star, ImagePlus } from "lucide-react";
import { uploadPhotoAction, deletePhotoAction } from "@/server/actions/projects";
import { cn } from "@/lib/utils";

const SHOTS = ["door", "inside", "left", "right", "ceiling", "other"] as const;
type Shot = (typeof SHOTS)[number];
export interface PhotoView { id: number; shotType: Shot; url: string; thumb: string }

/** Downscale on the phone before upload (big savings on mobile data). Falls back to the original file. */
async function shrink(file: File, max = 2400): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.type === "image/jpeg" && file.size < 3_000_000) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("toBlob"))), "image/jpeg", 0.88));
  } catch {
    return file;
  }
}

export function PhotoUploader({ projectId, photos }: { projectId: number; photos: PhotoView[] }) {
  const t = useTranslations("photos");
  const router = useRouter();
  const [busy, setBusy] = useState<Shot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  async function upload(shot: Shot, files: FileList | null) {
    if (!files?.length) return;
    setBusy(shot); setError(null);
    for (const f of Array.from(files)) {
      const blob = await shrink(f);
      const fd = new FormData();
      fd.set("shot", shot);
      fd.set("file", new File([blob], "photo.jpg", { type: blob.type || "image/jpeg" }));
      const r = await uploadPhotoAction(projectId, fd);
      if (!r.ok) { setError(t(`errors.${r.error ?? "bad_upload"}`)); break; }
      if (shot === "door") break;
    }
    setBusy(null);
    start(() => router.refresh());
  }

  return (
    <div className="space-y-3">
      {SHOTS.map((shot) => {
        const list = photos.filter((p) => p.shotType === shot);
        const required = shot === "door";
        return (
          <div key={shot} className={cn("card p-4", required && "border-gold-300")}>
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 font-semibold">{required && <Star className="size-4 fill-gold-500 text-gold-500" />}{t(`shots.${shot}`)}{required && <span className="text-xs font-normal text-gold-600">· {t("required")}</span>}</p>
                <p className="text-xs text-muted">{t(`help.${shot}`)}</p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                <label className="btn-primary cursor-pointer px-3">
                  {busy === shot ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                  <span className="hidden sm:inline">{list.length && required ? t("retake") : t("take")}</span>
                  <input ref={(el) => { inputs.current[shot] = el; }} type="file" accept="image/*" capture="environment" className="sr-only" disabled={!!busy}
                    onChange={(e) => { void upload(shot, e.target.files); e.target.value = ""; }} />
                </label>
                <label className="btn-ghost cursor-pointer px-3" title={t("upload")}>
                  <ImagePlus className="size-4" />
                  <input type="file" accept="image/*" multiple={!required} className="sr-only" disabled={!!busy}
                    onChange={(e) => { void upload(shot, e.target.files); e.target.value = ""; }} />
                </label>
              </div>
            </div>
            {list.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {list.map((p) => (
                  <div key={p.id} className={cn("group relative overflow-hidden rounded-xl bg-cream", required ? "aspect-[4/3] w-full max-w-md" : "size-24")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <a href={p.url} target="_blank" rel="noreferrer"><img src={required ? p.url : p.thumb} alt="" className="size-full object-cover" /></a>
                    <button type="button" aria-label={t("delete")} onClick={() => { if (confirm(t("confirmDelete"))) start(async () => { await deletePhotoAction(projectId, p.id); router.refresh(); }); }}
                      className="absolute right-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-black/55 text-white"><Trash2 className="size-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
