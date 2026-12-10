"use client";

import { useTranslations } from "next-intl";
import { CELLAR_TYPES, type CellarType, type CellarTypeDims } from "@/domain/types";
import { cn } from "@/lib/utils";

export interface TypeLabels { name: (p: CellarType) => string; desc: (p: CellarType) => string; approx: (w: number, d: number, h: number) => string }

/**
 * The four cellar types (small, regular, wide, ultra-wide), each with its door-closed reference photo.
 * `labels` overrides the seller-UI translations (the public page uses the client's language).
 */
export function CellarTypePicker({ types, thumbs, value, onChange, name, labels }: {
  types: Record<CellarType, CellarTypeDims>; thumbs: Partial<Record<CellarType, string>>; value: CellarType | null;
  onChange: (p: CellarType) => void; name?: string; labels?: TypeLabels;
}) {
  const t = useTranslations("sizes");
  const L: TypeLabels = labels ?? { name: (p) => t(p), desc: (p) => t(`desc.${p}`), approx: (w, d, h) => t("approx", { w, d, h }) };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      {CELLAR_TYPES.map((p) => {
        const d = types[p];
        const on = value === p;
        return (
          <button key={p} type="button" onClick={() => onChange(p)} aria-pressed={on}
            className={cn("card flex flex-col overflow-hidden text-left transition", on ? "border-wine-600 ring-2 ring-wine-100" : "hover:border-wine-200")}>
            {thumbs[p]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={thumbs[p]} alt="" className="aspect-[3/4] w-full bg-white object-contain p-2" />
              : <span className="aspect-[3/4] w-full bg-cream" />}
            <span className="space-y-0.5 p-2.5">
              <span className="block text-sm font-semibold">{L.name(p)}</span>
              <span className="block text-xs text-muted">{L.desc(p)}</span>
              <span className="block text-[11px] text-muted">{L.approx(d.widthIn, d.depthIn, d.heightIn)}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
