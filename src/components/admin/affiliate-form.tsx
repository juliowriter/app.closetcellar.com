"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { AdminState } from "@/server/actions/admin";

export interface AffiliateFormValues {
  name: string; code: string; email: string | null; phone: string | null; language: string; active: boolean;
  commissionMode: "percent" | "fixed"; commissionPct: number; commissionFixed: Record<string, number>; notes: string | null;
}

export function AffiliateForm({ value, packages, action }: {
  value: AffiliateFormValues; packages: { id: number; name: string }[]; action: (s: AdminState, fd: FormData) => Promise<AdminState>;
}) {
  const t = useTranslations("admin.affiliates");
  const [state, formAction] = useActionState(action, undefined);
  const [mode, setMode] = useState(value.commissionMode);
  return (
    <form action={formAction} className="space-y-4">
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{t("name")}</label><input id="name" name="name" required defaultValue={value.name} className="input" /></div>
        <div>
          <label className="label" htmlFor="code">{t("code")}</label>
          <input id="code" name="code" required maxLength={3} pattern="[A-Za-z0-9]{3}" defaultValue={value.code} className="input font-mono lowercase" autoCapitalize="none" autoComplete="off" />
          <p className="hint">{t("codeHelp")}</p>
        </div>
        <div><label className="label" htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" defaultValue={value.email ?? ""} className="input" /></div>
        <div><label className="label" htmlFor="phone">{t("phone")}</label><input id="phone" name="phone" type="tel" defaultValue={value.phone ?? ""} className="input" /></div>
        <div>
          <label className="label" htmlFor="language">{t("language")}</label>
          <select id="language" name="language" defaultValue={value.language} className="input">
            <option value="en">English</option><option value="pt">Português</option><option value="es">Español</option>
          </select>
          <p className="hint">{t("languageHelp")}</p>
        </div>
        <label className="flex items-center gap-2 self-center text-sm"><input type="checkbox" name="active" defaultChecked={value.active} className="size-5 accent-wine-600" />{t("active")}</label>
      </div>

      <div className="card space-y-4 p-5">
        <p className="font-semibold">{t("commission")}</p>
        <div className="flex flex-wrap gap-2">
          {(["percent", "fixed"] as const).map((m) => (
            <label key={m} className="cursor-pointer">
              <input type="radio" name="commissionMode" value={m} checked={mode === m} onChange={() => setMode(m)} className="peer sr-only" />
              <span className="chip px-3 py-1.5 text-sm peer-checked:border-wine-600 peer-checked:bg-wine-600 peer-checked:text-white">{t(`mode.${m}`)}</span>
            </label>
          ))}
        </div>
        {mode === "percent" ? (
          <div className="max-w-40">
            <label className="label" htmlFor="commissionPct">{t("pct")}</label>
            <input id="commissionPct" name="commissionPct" inputMode="decimal" defaultValue={value.commissionPct || ""} className="input" />
            <p className="hint">{t("pctHelp")}</p>
          </div>
        ) : (
          <>
            <input type="hidden" name="commissionPct" value={value.commissionPct} />
            <div className="grid gap-4 sm:grid-cols-3">
              {packages.map((p) => (
                <div key={p.id}>
                  <label className="label" htmlFor={`fixed_${p.id}`}>{p.name}</label>
                  <input id={`fixed_${p.id}`} name={`fixed_${p.id}`} inputMode="decimal" placeholder="$" defaultValue={value.commissionFixed[String(p.id)] ?? ""} className="input" />
                </div>
              ))}
            </div>
            <p className="hint">{t("fixedHelp")}</p>
          </>
        )}
        {mode === "percent" && packages.map((p) => value.commissionFixed[String(p.id)] != null && (
          <input key={p.id} type="hidden" name={`fixed_${p.id}`} value={value.commissionFixed[String(p.id)]} />
        ))}
      </div>

      <div className="card p-5">
        <label className="label" htmlFor="notes">{t("notes")}</label>
        <textarea id="notes" name="notes" rows={4} defaultValue={value.notes ?? ""} className="input" />
      </div>

      {state?.error && <p className="text-sm text-red-700">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}

/** Admin-only affiliate picker on a project. */
export function ProjectAffiliateForm({ current, options, action }: {
  current: number | null; options: { id: number; label: string }[]; action: (s: AdminState, fd: FormData) => Promise<AdminState>;
}) {
  const t = useTranslations("admin.affiliates");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="card space-y-3 p-5">
      <label className="label" htmlFor="affiliateId">{t("projectAffiliate")}</label>
      <div className="flex gap-2">
        <select id="affiliateId" name="affiliateId" defaultValue={current ?? ""} className="input">
          <option value="">{t("noAffiliate")}</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <Submit className="shrink-0">{t("save")}</Submit>
      </div>
      <p className="hint">{t("projectAffiliateHelp")}</p>
      {state?.error && <p className="text-sm text-red-700">{t.has(`errors.${state.error}`) ? t(`errors.${state.error}`) : state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
    </form>
  );
}
