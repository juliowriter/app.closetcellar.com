"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Star, Trash2 } from "lucide-react";
import { Submit } from "@/components/ui/submit";
import { catalogImageAction, type AdminState } from "@/server/actions/admin";
import type { CatalogAttrs, CatalogType } from "@/domain/types";

interface Field { name: keyof CatalogAttrs; kind: "text" | "num" | "bool" | "select" | "url"; options?: string[] }

/** Purchasing details, on every catalog type (admin only). */
const PURCHASE_FIELDS: Field[] = [{ name: "supplier", kind: "text" }, { name: "sku", kind: "text" }, { name: "productUrl", kind: "url" }];

const FIELDS: Record<CatalogType, Field[]> = {
  wood: [{ name: "colorFamily", kind: "text" }],
  rack: [
    { name: "rackType", kind: "select", options: ["cork_forward", "label_forward", "peg", "wire", "back_shelf"] }, { name: "finish", kind: "text" },
    { name: "bottlesPerUnit", kind: "num" }, { name: "unitWidthIn", kind: "num" }, { name: "unitHeightIn", kind: "num" }, { name: "depthIn", kind: "num" },
  ],
  display: [{ name: "caseColor", kind: "text" }, { name: "shape", kind: "select", options: ["square", "rectangular", "round"] }],
  door: [
    { name: "doorType", kind: "select", options: ["glass", "insulated_glass", "sealed"] }, { name: "frameColor", kind: "text" }, { name: "handle", kind: "text" },
    { name: "sizes", kind: "text" }, { name: "doorHeightIn", kind: "select", options: ["", "80", "96"] }, { name: "climateReady", kind: "bool" },
    { name: "sidePanelPrice", kind: "num" }, { name: "sidePanelCost", kind: "num" },
  ],
  lighting: [{ name: "lightType", kind: "select", options: ["led_strip", "puck", "motion"] }],
  cooling: [{ name: "maxCuFt", kind: "num" }, { name: "needsElectrician", kind: "bool" }],
  addon: [
    { name: "basis", kind: "select", options: ["flat", "sqft", "hour"] },
    { name: "code", kind: "select", options: ["", "floor_flat", "floor_elevated", "insulation", "electrician", "shelf_removal", "trip_fee"] },
    { name: "defaultQty", kind: "num" }, { name: "platformHeightIn", kind: "num" },
  ],
};

export interface CatalogFormItem {
  id?: number; type: CatalogType; name: string; price: number; cost: number | null; renderDescription: string;
  active: boolean; sort: number; placeholder: boolean; attrs: CatalogAttrs; images: { key: string; url: string }[];
}

export function CatalogForm({ item, action }: { item: CatalogFormItem; action: (s: AdminState, fd: FormData) => Promise<AdminState> }) {
  const t = useTranslations("admin.catalog");
  const tf = useTranslations("admin.fields");
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="type" value={item.type} />
      {!item.id && <input type="hidden" name="_new" value="1" />}
      <div className="card space-y-4 p-5">
        <div><label className="label" htmlFor="name">{tf("name")}</label><input id="name" name="name" defaultValue={item.name} required className="input" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="price">{t(`priceLabel.${item.type}`)}</label><input id="price" name="price" inputMode="decimal" defaultValue={item.price} className="input" /></div>
          <div><label className="label" htmlFor="cost">{t("costLabel")}</label><input id="cost" name="cost" inputMode="decimal" defaultValue={item.cost ?? ""} className="input" /><p className="hint">{t("costHelp")}</p></div>
        </div>
        <div>
          <label className="label" htmlFor="renderDescription">{t("renderDescription")}</label>
          <textarea id="renderDescription" name="renderDescription" rows={2} defaultValue={item.renderDescription} className="input" maxLength={400} />
          <p className="hint">{t("renderHelp")}</p>
        </div>
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        {[...FIELDS[item.type], ...PURCHASE_FIELDS].map((f) => {
          const v = item.attrs[f.name];
          const id = `f_${f.name}`;
          if (f.kind === "bool") return (
            <label key={f.name} className="flex items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" name={f.name} defaultChecked={!!v} className="size-5 accent-wine-600" />{tf(f.name)}</label>
          );
          if (f.kind === "select") return (
            <div key={f.name}><label className="label" htmlFor={id}>{tf(f.name)}</label>
              <select key={String(v ?? f.options![0])} id={id} name={f.name} defaultValue={String(v ?? f.options![0])} className="input">
                {f.options!.map((o) => <option key={o} value={o}>{o ? tf(`opt.${o}`) : "—"}</option>)}
              </select>
            </div>
          );
          if (f.kind === "url") return (
            <div key={f.name} className="sm:col-span-2"><label className="label" htmlFor={id}>{tf(f.name)}</label>
              <div className="flex gap-2">
                <input id={id} name={f.name} type="url" inputMode="url" placeholder="https://" defaultValue={v == null ? "" : String(v)} className="input" />
                {typeof v === "string" && v && <a href={v} target="_blank" rel="noopener noreferrer" className="btn-ghost shrink-0">{t("openLink")}</a>}
              </div>
            </div>
          );
          return (
            <div key={f.name}><label className="label" htmlFor={id}>{tf(f.name)}</label>
              <input id={id} name={f.name} inputMode={f.kind === "num" ? "decimal" : undefined} defaultValue={v == null ? "" : String(v)} className="input" /></div>
          );
        })}
        {item.type === "addon" && <p className="hint sm:col-span-2">{t("codeHelp")}</p>}
        {item.type === "display" && <p className="hint sm:col-span-2">{t("thermometerHelp")}</p>}
        <p className="hint sm:col-span-2">{t("adminOnlyHelp")}</p>
      </div>

      {/* Keyed by the saved image list: remounts after a save that changed images (clears the file input). */}
      <ImagesBlock key={item.images.map((i) => i.key).join("|")} itemId={item.id} initial={item.images} />

      <div className="card flex flex-wrap items-center gap-5 p-5 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={item.active} className="size-5 accent-wine-600" />{tf("active")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="placeholder" defaultChecked={item.placeholder} className="size-5 accent-wine-600" />{t("placeholderFlag")}</label>
        <label className="flex items-center gap-2">{tf("sort")}<input name="sort" inputMode="numeric" defaultValue={item.sort} className="input w-20 py-1.5" /></label>
      </div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}

function ImagesBlock({ itemId, initial }: { itemId?: number; initial: { key: string; url: string }[] }) {
  const t = useTranslations("admin.catalog");
  const router = useRouter();
  const [, start] = useTransition();
  const [images, setImages] = useState(initial);
  const img = (key: string, op: "remove" | "main") => {
    if (!itemId) return;
    setImages((xs) => (op === "remove" ? xs.filter((x) => x.key !== key) : [xs.find((x) => x.key === key)!, ...xs.filter((x) => x.key !== key)]));
    start(async () => { await catalogImageAction(itemId, key, op); router.refresh(); });
  };
  return (
      <div className="card space-y-3 p-5">
        <p className="label">{t("images")}</p>
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((im, i) => (
              <div key={im.key} className="relative size-28 overflow-hidden rounded-xl bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={im.url} alt="" className="size-full object-cover" />
                {i === 0 && <span className="absolute left-1 top-1 rounded bg-wine-600 px-1.5 text-[10px] font-bold text-white">{t("main")}</span>}
                <div className="absolute inset-x-1 bottom-1 flex justify-end gap-1">
                  {i > 0 && <button type="button" onClick={() => img(im.key, "main")} className="grid size-7 place-items-center rounded-full bg-black/55 text-white" aria-label={t("makeMain")}><Star className="size-3.5" /></button>}
                  <button type="button" onClick={() => img(im.key, "remove")} className="grid size-7 place-items-center rounded-full bg-black/55 text-white" aria-label={t("removeImage")}><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
        <input type="file" name="images" accept="image/*" multiple className="block text-sm" />
        <p className="hint">{t("imagesHelp")}</p>
      </div>
  );
}
