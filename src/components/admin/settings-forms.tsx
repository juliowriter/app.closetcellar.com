"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { AdminState } from "@/server/actions/admin";
import type { PricingSettings } from "@/domain/types";
import type { RenderSettings } from "@/server/settings";

function Num({ name, label, value, suffix, hint }: { name: string; label: string; value: number; suffix?: string; hint?: string }) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <div className="relative"><input id={name} name={name} inputMode="decimal" defaultValue={value} className="input pr-12" />{suffix && <span className="absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">{suffix}</span>}</div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function PricingForm({ s, action }: { s: PricingSettings; action: (st: AdminState, fd: FormData) => Promise<AdminState> }) {
  const t = useTranslations("admin.settings");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <Num name="wastePct" label={t("wastePct")} value={s.wastePct} suffix="%" hint={t("wasteHelp")} />
        <Num name="markupPct" label={t("markupPct")} value={s.markupPct} suffix="%" hint={t("markupHelp")} />
        <div>
          <label className="label" htmlFor="roundingRule">{t("roundingRule")}</label>
          <select key={String(s.roundingRule)} id="roundingRule" name="roundingRule" defaultValue={s.roundingRule} className="input">
            {["none", "nearest_1", "nearest_10", "nearest_50", "nearest_100", "up_99"].map((r) => <option key={r} value={r}>{t(`rounding.${r}`)}</option>)}
          </select>
        </div>
        <Num name="tripFee" label={t("tripFee")} value={s.tripFee} suffix="$" />
        <Num name="depositPct" label={t("depositPct")} value={s.depositPct} suffix="%" />
        <Num name="maxDiscountPct" label={t("maxDiscountPct")} value={s.maxDiscountPct} suffix="%" />
        <Num name="quoteValidityDays" label={t("quoteValidityDays")} value={s.quoteValidityDays} suffix={t("days")} />
      </div>
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <p className="font-semibold sm:col-span-2">{t("rackFit")}</p>
        <Num name="rackVerticalClearanceIn" label={t("rackVertical")} value={s.rackVerticalClearanceIn} suffix="in" hint={t("rackVerticalHelp")} />
        <Num name="rackWallClearanceIn" label={t("rackWall")} value={s.rackWallClearanceIn} suffix="in" hint={t("rackWallHelp")} />
      </div>
      <p className="hint">{t("minimumsNote")}</p>
      {state?.error && <p className="text-sm text-red-700">{t("error")} ({state.error})</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}

export function RenderForm({ r, action }: { r: RenderSettings; action: (st: AdminState, fd: FormData) => Promise<AdminState> }) {
  const t = useTranslations("admin.rendering");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="model">{t("model")}</label><input id="model" name="model" defaultValue={r.model} className="input font-mono text-sm" /><p className="hint">{t("modelHelp")}</p></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="params">{t("params")}</label><textarea id="params" name="params" rows={4} defaultValue={JSON.stringify(r.params, null, 2)} className="input font-mono text-sm" /><p className="hint">{t("paramsHelp")}</p></div>
        <Num name="costPerImageUsd" label={t("costPerImage")} value={r.costPerImageUsd} suffix="$" hint={t("costHelp")} />
        <Num name="monthlyCapUsd" label={t("monthlyCap")} value={r.monthlyCapUsd} suffix="$" />
        <Num name="maxPerProject" label={t("maxPerProject")} value={r.maxPerProject} />
        <div><label className="label" htmlFor="labelText">{t("labelText")}</label><input id="labelText" name="labelText" defaultValue={r.labelText} className="input" /></div>
      </div>
      <div className="card space-y-2 p-5">
        <label className="label" htmlFor="promptTemplate">{t("template")}</label>
        <textarea key={r.promptTemplate} id="promptTemplate" name="promptTemplate" rows={16} defaultValue={r.promptTemplate} className="input font-mono text-xs leading-relaxed" />
        <p className="hint">{t("templateHelp")}</p>
        <p className="font-mono text-[11px] text-muted">{"{wood_sides} {wood_back} {wood_ceiling} {racks} {layout} {door} {door_state} {lighting} {floor} {cooling} {style} {location}"}</p>
      </div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}
