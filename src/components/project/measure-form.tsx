"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { ActionState } from "@/server/actions/projects";
import type { Measurements } from "@/domain/types";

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

export function MeasureForm({ action, m, underStairs }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; m: Measurements; underStairs: boolean }) {
  const t = useTranslations("measure");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <div className="card space-y-4 p-5">
        <p className="font-semibold">{t("closet")}</p>
        <div className="grid grid-cols-3 gap-3">
          <Num name="widthIn" label={t("width")} value={m.widthIn} />
          <Num name="depthIn" label={t("depth")} value={m.depthIn} />
          <Num name="heightIn" label={t("height")} value={m.heightIn} />
        </div>
        <p className="hint">{t("closetHelp")}</p>
        <div className="grid grid-cols-2 gap-3">
          <Num name="doorWidthIn" label={t("doorWidth")} value={m.doorWidthIn} />
          <Num name="doorHeightIn" label={t("doorHeight")} value={m.doorHeightIn} />
        </div>
        {underStairs ? (
          <Num name="lowSideHeightIn" label={t("lowSide")} value={m.lowSideHeightIn} hint={t("lowSideHelp")} />
        ) : (
          <details className="text-sm" open={!!m.lowSideHeightIn}>
            <summary className="cursor-pointer text-muted">{t("sloped")}</summary>
            <div className="mt-3"><Num name="lowSideHeightIn" label={t("lowSide")} value={m.lowSideHeightIn} hint={t("lowSideHelp")} /></div>
          </details>
        )}
      </div>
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
