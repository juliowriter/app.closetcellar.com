"use client";

import { useTranslations } from "next-intl";
import { DoorClosed, Columns2 } from "lucide-react";
import { SIZE_PRESETS, type SizePreset, type SizePresetDims } from "@/domain/types";
import { cn } from "@/lib/utils";

/** Six standard closet sizes, used instead of measuring. Shows each preset's approximate dimensions. */
export interface SizeLabels { name: (p: SizePreset) => string; approx: (w: number, d: number, h: number) => string; doubleDoors: string }

/** `labels` overrides the seller-UI translations (the public page uses the client's language). */
export function SizePicker({ presets, value, onChange, name, labels }: {
  presets: Record<SizePreset, SizePresetDims>; value: SizePreset | null; onChange: (p: SizePreset) => void; name?: string; labels?: SizeLabels;
}) {
  const t = useTranslations("sizes");
  const L: SizeLabels = labels ?? { name: (p) => t(p), approx: (w, d, h) => t("approx", { w, d, h }), doubleDoors: t("doubleDoors") };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      {SIZE_PRESETS.map((p) => {
        const d = presets[p];
        const on = value === p;
        return (
          <button key={p} type="button" onClick={() => onChange(p)} aria-pressed={on}
            className={cn("card flex flex-col items-start gap-1 p-3 text-left transition", on ? "border-wine-600 ring-2 ring-wine-100" : "hover:border-wine-200")}>
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              {d.doorCount === 2 ? <Columns2 className="size-4 text-wine-600" /> : <DoorClosed className="size-4 text-wine-600" />}{L.name(p)}
            </span>
            <span className="text-xs text-muted">{L.approx(d.widthIn, d.depthIn, d.heightIn)}</span>
            {d.doorCount === 2 && <span className="text-[11px] text-gold-600">{L.doubleDoors}</span>}
          </button>
        );
      })}
    </div>
  );
}
