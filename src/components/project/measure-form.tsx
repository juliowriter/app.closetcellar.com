"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { ActionState } from "@/server/actions/projects";
import { CellarTypePicker } from "@/components/ui/size-picker";
import { DOOR_HEIGHTS, type Measurements, type CellarType, type CellarTypeDims } from "@/domain/types";
import { cn } from "@/lib/utils";

function Num({ name, label, value, hint }: { name: keyof Measurements; label: string; value?: number; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="relative">
        <input id={name} name={name} inputMode="decimal" pattern="[0-9]*[.,]?[0-9]*" defaultValue={value ?? ""} className="input pr-10" />
        <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">in</span>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function MeasureForm({ action, m, underStairs, types, thumbs, above }: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>; m: Measurements; underStairs: boolean;
  types: Record<CellarType, CellarTypeDims>; thumbs: Partial<Record<CellarType, string>>; above: number;
}) {
  const t = useTranslations("measure");
  const [state, formAction] = useActionState(action, undefined);
  const [mode, setMode] = useState<"measured" | "preset">(m.cellarType && !m.estimated ? "measured" : "preset");
  const [type, setType] = useState<CellarType | null>(m.cellarType ?? null);
  const [doorH, setDoorH] = useState<number>(m.doorHeightIn === 96 ? 96 : 80);
  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="mode" value={mode} />
      <div className="card space-y-3 p-5">
        <p className="font-semibold">{t("typeTitle")}</p>
        <CellarTypePicker types={types} thumbs={thumbs} value={type} onChange={setType} name="cellarType" />
        <p className="hint">{t("typeHelp")}</p>
      </div>
      <div className="card space-y-3 p-5">
        <p className="font-semibold">{t("doorHeightTitle")}</p>
        <input type="hidden" name="doorHeightIn" value={doorH} />
        <div className="flex flex-wrap gap-2">
          {DOOR_HEIGHTS.map((h) => (
            <button key={h} type="button" aria-pressed={doorH === h} onClick={() => setDoorH(h)} className={cn("chip px-3 py-2 text-sm", doorH === h && "chip-on")}>{t(`doorHeights.${h}`)}</button>
          ))}
        </div>
        <p className="hint">{t("doorHeightHelp", { above, h: doorH + above })}</p>
      </div>
      <div className="flex gap-1.5" role="tablist">
        {(["measured", "preset"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} onClick={() => setMode(k)} className={cn("chip px-3 py-1.5 text-sm", mode === k && "chip-on")}>{t(`mode.${k}`)}</button>
        ))}
      </div>
      {mode === "preset" ? (
        <p className="card p-4 text-sm text-muted">{type ? t("presetHelp", { w: types[type].widthIn, d: types[type].depthIn, h: doorH + above }) : t("errors.pick_size")}</p>
      ) : (
      <div className="card space-y-4 p-5">
        <p className="font-semibold">{t("closet")}</p>
        <div className="grid grid-cols-3 gap-3">
          <Num name="widthIn" label={t("width")} value={m.widthIn} />
          <Num name="depthIn" label={t("depth")} value={m.depthIn} />
          <Num name="doorWidthIn" label={t("doorWidth")} value={m.doorWidthIn} />
        </div>
        <p className="hint">{t("closetHelp")}</p>
        {underStairs ? (
          <Num name="lowSideHeightIn" label={t("lowSide")} value={m.lowSideHeightIn} hint={t("lowSideHelp")} />
        ) : (
          <details className="text-sm" open={!!m.lowSideHeightIn}>
            <summary className="cursor-pointer text-muted">{t("sloped")}</summary>
            <div className="mt-3"><Num name="lowSideHeightIn" label={t("lowSide")} value={m.lowSideHeightIn} hint={t("lowSideHelp")} /></div>
          </details>
        )}
      </div>
      )}
      <div className="card space-y-3 p-5">
        <p className="font-semibold">{t("site")}</p>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="outletNearby" defaultChecked={m.outletNearby} className="size-5 accent-wine-600" />{t("outlet")}</label>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" name="shelvingToRemove" defaultChecked={m.shelvingToRemove} className="size-5 accent-wine-600" />{t("shelving")}</label>
        <div><label className="label" htmlFor="floorType">{t("floorType")}</label><input id="floorType" name="floorType" defaultValue={m.floorType ?? ""} className="input" placeholder={t("floorTypePh")} /></div>
        <div><label className="label" htmlFor="notes">{t("notes")}</label><textarea id="notes" name="notes" rows={2} defaultValue={m.notes ?? ""} className="input" /></div>
      </div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <div className="flex justify-end gap-2">
        <Submit variant="ghost">{t("save")}</Submit>
        <Submit name="next" value="1">{t("saveNext")}</Submit>
      </div>
    </form>
  );
}
