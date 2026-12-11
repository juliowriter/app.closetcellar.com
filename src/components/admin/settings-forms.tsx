"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { AdminState } from "@/server/actions/admin";
import { CELLAR_TYPES, type PricingSettings } from "@/domain/types";
import type { RenderSettings, WebSettings } from "@/server/settings";
import { CopyLink } from "@/components/ui/copy-link";
import { PROMPT_PLACEHOLDERS } from "@/domain/prompt";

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
  const ts = useTranslations("sizes");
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
      <div className="card space-y-3 p-5">
        <div><p className="font-semibold">{t("cellarTypes")}</p><p className="hint">{t("cellarTypesHelp")}</p></div>
        <div className="max-w-xs"><Num name="ceilingAboveDoorIn" label={t("ceilingAboveDoor")} value={s.ceilingAboveDoorIn} suffix="in" hint={t("ceilingAboveDoorHelp")} /></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted">
              <th className="py-1 pr-2 font-medium">{t("cellarType")}</th>
              {(["widthIn", "depthIn", "doorWidthIn"] as const).map((k) => <th key={k} className="px-1 py-1 font-medium">{t(`sp.${k}`)}</th>)}
              <th className="px-1 py-1 font-medium">{t("sp.panelWidthIn")}</th>
            </tr></thead>
            <tbody>
              {CELLAR_TYPES.map((p) => (
                <tr key={p} className="border-t border-line">
                  <td className="py-1.5 pr-2 font-medium">{ts(p)}</td>
                  {(["widthIn", "depthIn", "doorWidthIn"] as const).map((k) => (
                    <td key={k} className="px-1 py-1.5"><input name={`sp_${p}_${k}`} inputMode="decimal" defaultValue={s.cellarTypes[p][k]} aria-label={`${ts(p)} ${t(`sp.${k}`)}`} className="input w-16 px-2 py-1.5 text-sm" /></td>
                  ))}
                  <td className="px-1 py-1.5">{p === "wide"
                    ? <input name="sp_wide_panelWidthIn" inputMode="decimal" defaultValue={s.cellarTypes.wide.panelWidthIn ?? 30} aria-label={`${ts(p)} ${t("sp.panelWidthIn")}`} className="input w-16 px-2 py-1.5 text-sm" />
                    : <span className="text-muted">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div className="sm:col-span-2"><p className="font-semibold">{t("imagesTitle")}</p><p className="hint">{t("imagesHelp")}</p></div>
        {(["sellerImages", "webImages"] as const).map((k) => (
          <div key={k}>
            <label className="label" htmlFor={k}>{t(k)}</label>
            <select key={r[k]} id={k} name={k} defaultValue={r[k]} className="input">
              <option value="closed">{t("images.closed")}</option>
              <option value="pair">{t("images.pair")}</option>
            </select>
          </div>
        ))}
      </div>
      <div className="card space-y-2 p-5">
        <label className="label" htmlFor="promptTemplate">{t("template")}</label>
        <textarea key={r.promptTemplate} id="promptTemplate" name="promptTemplate" rows={16} defaultValue={r.promptTemplate} className="input font-mono text-xs leading-relaxed" />
        <p className="hint">{t("templateHelp")}</p>
        <p className="font-mono text-[11px] text-muted">{PROMPT_PLACEHOLDERS}</p>
      </div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}

export function WebForm({ w, users, link, action }: {
  w: WebSettings; users: { id: number; name: string; email: string }[]; link: string;
  action: (st: AdminState, fd: FormData) => Promise<AdminState>;
}) {
  const t = useTranslations("admin.settings.web");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="card space-y-4 p-5">
      <div>
        <h2 className="h2">{t("title")}</h2>
        <p className="text-sm text-muted">{t("help")}</p>
      </div>
      <CopyLink url={link} />
      <label className="flex items-center gap-2 text-sm font-medium">
        <input key={String(w.enabled)} type="checkbox" name="enabled" defaultChecked={w.enabled} className="size-5 accent-wine-600" />{t("enabled")}
      </label>
      <div>
        <label className="label" htmlFor="leadOwnerUserId">{t("leadOwner")}</label>
        <select key={String(w.leadOwnerUserId)} id="leadOwnerUserId" name="leadOwnerUserId" defaultValue={w.leadOwnerUserId ?? ""} className="input">
          <option value="">{t("firstAdmin")}</option>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name} · {u.email}</option>)}
        </select>
        <p className="hint">{t("leadOwnerHelp")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Num name="maxEstimatesPerIpPerDay" label={t("perIp")} value={w.maxEstimatesPerIpPerDay} />
        <Num name="maxRenderPairsPerEmail30d" label={t("perEmail")} value={w.maxRenderPairsPerEmail30d} hint={t("perEmailHelp")} />
      </div>
      {state?.error && <p className="text-sm text-red-700">{t("error")}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}
