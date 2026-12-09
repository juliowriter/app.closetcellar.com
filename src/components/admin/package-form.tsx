"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { AdminState } from "@/server/actions/admin";
import type { PackageDefaults } from "@/domain/types";

interface Opt { id: number; name: string; type: string; code?: string }
interface Pkg { name: string; minPrice: number; climate: boolean; installDays: string; active: boolean; sort: number; copy: Record<string, { summary: string; includes: string[] }>; defaults: PackageDefaults }

export function PackageForm({ pkg, items, action }: { pkg: Pkg; items: Opt[]; action: (s: AdminState, fd: FormData) => Promise<AdminState> }) {
  const t = useTranslations("admin.packages");
  const [state, formAction] = useActionState(action, undefined);
  const d = pkg.defaults.selections ?? {};
  const sel = (name: string, type: string, value?: number | null) => (
    <div>
      <label className="label" htmlFor={name}>{t(`d.${name}`)}</label>
      <select key={String(value ?? "")} id={name} name={`d_${name}`} defaultValue={value ?? ""} className="input">
        <option value="">—</option>
        {items.filter((i) => i.type === type).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
      </select>
    </div>
  );
  const addons = items.filter((i) => i.type === "addon" && !["floor_flat", "floor_elevated", "insulation", "trip_fee"].includes(i.code ?? ""));
  return (
    <form action={formAction} className="space-y-4">
      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        <div><label className="label" htmlFor="name">{t("name")}</label><input id="name" name="name" defaultValue={pkg.name} className="input" /></div>
        <div><label className="label" htmlFor="minPrice">{t("minPrice")}</label><input id="minPrice" name="minPrice" inputMode="decimal" defaultValue={pkg.minPrice} className="input" /></div>
        <div><label className="label" htmlFor="installDays">{t("installDays")}</label><input id="installDays" name="installDays" defaultValue={pkg.installDays} className="input" /></div>
        <div><label className="label" htmlFor="sort">{t("sort")}</label><input id="sort" name="sort" inputMode="numeric" defaultValue={pkg.sort} className="input" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="climate" defaultChecked={pkg.climate} className="size-5 accent-wine-600" />{t("climate")}</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={pkg.active} className="size-5 accent-wine-600" />{t("active")}</label>
      </div>
      <div className="card space-y-4 p-5">
        <p className="font-semibold">{t("defaults")}</p>
        <p className="hint -mt-2">{t("defaultsHelp")}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {sel("woodSidesId", "wood", d.woodSidesId)}{sel("woodBackId", "wood", d.woodBackId)}{sel("woodCeilingId", "wood", d.woodCeilingId)}
          {sel("rackId", "rack", d.rackId)}
          <div><label className="label" htmlFor="rackLayout">{t("d.rackLayout")}</label>
            <select key={String(d.rackLayout ?? "sides")} id="rackLayout" name="d_rackLayout" defaultValue={d.rackLayout ?? "sides"} className="input"><option value="sides">{t("layout.sides")}</option><option value="sides_back">{t("layout.sides_back")}</option></select></div>
          {sel("doorId", "door", d.doorId)}{!pkg.climate && sel("displayId", "display", d.displayId)}{sel("lightingId", "lighting", d.lightingId)}
          <div><label className="label" htmlFor="floor">{t("d.floor")}</label>
            <select key={String(d.floor ?? "none")} id="floor" name="d_floor" defaultValue={d.floor ?? "none"} className="input"><option value="none">{t("floor.none")}</option><option value="flat">{t("floor.flat")}</option><option value="elevated">{t("floor.elevated")}</option></select></div>
        </div>
        {addons.length > 0 && (
          <div><p className="label">{t("d.addons")}</p>
            <div className="flex flex-wrap gap-3">{addons.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="d_addons" value={a.id} defaultChecked={d.addons?.some((x) => x.id === a.id)} className="size-4 accent-wine-600" />{a.name}</label>
            ))}</div></div>
        )}
        {pkg.climate && <p className="hint">{t("climateNote")}</p>}
      </div>
      {(["en", "pt", "es"] as const).map((l) => (
        <div key={l} className="card space-y-3 p-5">
          <p className="font-semibold">{t(`lang.${l}`)}</p>
          <div><label className="label" htmlFor={`summary_${l}`}>{t("summary")}</label><textarea id={`summary_${l}`} name={`summary_${l}`} rows={2} defaultValue={pkg.copy[l]?.summary ?? ""} className="input" /></div>
          <div><label className="label" htmlFor={`includes_${l}`}>{t("includes")}</label><textarea id={`includes_${l}`} name={`includes_${l}`} rows={5} defaultValue={(pkg.copy[l]?.includes ?? []).join("\n")} className="input" /><p className="hint">{t("includesHelp")}</p></div>
        </div>
      ))}
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}
