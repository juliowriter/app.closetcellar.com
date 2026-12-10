"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import { CELLAR_TYPES } from "@/domain/types";
import { uploadLibraryAction, updateLibraryAction, type AdminState } from "@/server/actions/admin";

interface Opt { v: string; l: string }
interface Item { id: number; thumb: string; title: string; kind: "real" | "concept"; active: boolean; location?: string; woodId?: number | null; rackFinish?: string; packageCode?: string; template?: boolean; size?: string; doorState?: string; role?: string; fromProject: boolean }

function TagFields({ locations, woods, packages, item }: { locations: Opt[]; woods: Opt[]; packages: Opt[]; item?: Partial<Item> }) {
  const t = useTranslations("admin.library");
  const ts = useTranslations("sizes");
  return (
    <>
      <label className="flex items-center gap-2 text-sm"><input key={String(!!item?.template)} type="checkbox" name="template" defaultChecked={!!item?.template} className="size-4 accent-wine-600" />{t("template")}</label>
      <select key={`size-${item?.size ?? ""}`} name="size" defaultValue={item?.size ?? ""} className="input py-1.5 text-sm"><option value="">{t("size")}</option>{CELLAR_TYPES.map((p) => <option key={p} value={p}>{ts(p)}</option>)}</select>
      <select key={`ds-${item?.doorState ?? ""}`} name="doorState" defaultValue={item?.doorState ?? "closed"} className="input py-1.5 text-sm"><option value="closed">{t("doorClosed")}</option><option value="open">{t("doorOpen")}</option></select>
      <label className="flex items-center gap-2 text-sm"><input key={String(item?.role === "cooling")} type="checkbox" name="cooling" defaultChecked={item?.role === "cooling"} className="size-4 accent-wine-600" />{t("coolingRef")}</label>
      <select key={String(item?.kind ?? "concept")} name="kind" defaultValue={item?.kind ?? "concept"} className="input py-1.5 text-sm"><option value="concept">{t("concept")}</option><option value="real">{t("real")}</option></select>
      <select key={String(item?.location ?? "")} name="location" defaultValue={item?.location ?? ""} className="input py-1.5 text-sm"><option value="">{t("location")}</option>{locations.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
      <select key={String(item?.woodId ?? "")} name="woodId" defaultValue={item?.woodId ?? ""} className="input py-1.5 text-sm"><option value="">{t("wood")}</option>{woods.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
      <input name="rackFinish" defaultValue={item?.rackFinish ?? ""} placeholder={t("rackFinish")} className="input py-1.5 text-sm" />
      <select key={String(item?.packageCode ?? "")} name="packageCode" defaultValue={item?.packageCode ?? ""} className="input py-1.5 text-sm"><option value="">{t("package")}</option>{packages.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
    </>
  );
}

function ItemForm({ item, ...opts }: { item: Item; locations: Opt[]; woods: Opt[]; packages: Opt[] }) {
  const t = useTranslations("admin.library");
  const [state, action] = useActionState<AdminState, FormData>(updateLibraryAction.bind(null, item.id), undefined);
  return (
    <form action={action} className="card flex flex-col overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.thumb} alt="" className="aspect-[4/3] w-full object-cover" />
      <div className="grid gap-2 p-3">
        <input name="title" defaultValue={item.title} placeholder={t("titleField")} className="input py-1.5 text-sm" />
        <TagFields {...opts} item={item} />
        <label className="flex items-center gap-2 text-sm"><input key={String(item.active)} type="checkbox" name="active" defaultChecked={item.active} className="size-4 accent-wine-600" />{t("visible")}</label>
        {item.fromProject && <p className="text-[11px] text-muted">{t("fromProject")}</p>}
        <Submit variant="ghost" className="py-1.5 text-xs">{state?.ok ? t("saved") : t("save")}</Submit>
      </div>
    </form>
  );
}

export function LibraryAdmin({ items, locations, woods, packages }: { items: Item[]; locations: Opt[]; woods: Opt[]; packages: Opt[] }) {
  const t = useTranslations("admin.library");
  const [state, action] = useActionState(uploadLibraryAction, undefined);
  return (
    <div className="space-y-5">
      <p className="rounded-xl bg-cream p-3 text-sm text-muted">{t("templateHelp")}</p>
      <form action={action} className="card grid gap-2 p-5 sm:grid-cols-3">
        <p className="font-semibold sm:col-span-3">{t("upload")}</p>
        <input type="file" name="files" accept="image/*" multiple required className="text-sm sm:col-span-3" />
        <input name="title" placeholder={t("titleField")} className="input py-1.5 text-sm" />
        <TagFields locations={locations} woods={woods} packages={packages} />
        {state?.error && <p className="text-sm text-red-700 sm:col-span-3">{t(`errors.${state.error}`)}</p>}
        {state?.ok && <p className="text-sm text-emerald-700 sm:col-span-3">{t("uploaded")}</p>}
        <div className="sm:col-span-3"><Submit>{t("uploadBtn")}</Submit></div>
      </form>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((i) => <ItemForm key={i.id} item={i} locations={locations} woods={woods} packages={packages} />)}
      </div>
    </div>
  );
}
