"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { ActionState } from "@/server/actions/projects";

const LOCATIONS = ["hallway", "pantry", "under_stairs", "foyer", "dining", "game_room", "other"] as const;

interface Props {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  initial?: { name?: string; phone?: string | null; email?: string | null; address?: string | null; language?: string; location?: string; notes?: string | null; consent?: boolean };
  isNew?: boolean;
}

export function ClientForm({ action, initial = {}, isNew }: Props) {
  const t = useTranslations("client");
  const tl = useTranslations("location");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      <div className="card space-y-4 p-5">
        <div><label className="label" htmlFor="name">{t("name")} *</label><input id="name" name="name" required defaultValue={initial.name} className="input" autoComplete="off" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="phone">{t("phone")}</label><input id="phone" name="phone" type="tel" defaultValue={initial.phone ?? ""} className="input" placeholder="+1 407 555 0100" /></div>
          <div><label className="label" htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" defaultValue={initial.email ?? ""} className="input" /></div>
        </div>
        <div><label className="label" htmlFor="address">{t("address")}</label><input id="address" name="address" defaultValue={initial.address ?? ""} className="input" /></div>
        <div>
          <span className="label">{t("language")}</span>
          <div className="flex gap-2">
            {(["en", "pt", "es"] as const).map((l) => (
              <label key={l} className="flex-1">
                <input type="radio" name="language" value={l} defaultChecked={(initial.language ?? "en") === l} className="peer sr-only" />
                <span className="block cursor-pointer rounded-xl border border-line bg-white px-3 py-2.5 text-center text-sm font-medium peer-checked:border-wine-600 peer-checked:bg-wine-50 peer-checked:text-wine-700">{t(`lang.${l}`)}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="card space-y-4 p-5">
        <div>
          <span className="label">{t("location")}</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LOCATIONS.map((l) => (
              <label key={l}>
                <input type="radio" name="location" value={l} defaultChecked={(initial.location ?? "hallway") === l} className="peer sr-only" />
                <span className="block cursor-pointer rounded-xl border border-line bg-white px-3 py-2.5 text-center text-sm font-medium peer-checked:border-wine-600 peer-checked:bg-wine-50 peer-checked:text-wine-700">{tl(l)}</span>
              </label>
            ))}
          </div>
        </div>
        <div><label className="label" htmlFor="notes">{t("notes")}</label><textarea id="notes" name="notes" rows={3} defaultValue={initial.notes ?? ""} className="input" /></div>
        {!isNew && (
          <label className="flex items-start gap-3 rounded-xl bg-cream p-3 text-sm">
            <input type="checkbox" name="consent" defaultChecked={initial.consent} className="mt-0.5 size-5 accent-wine-600" />
            <span><b>{t("consent")}</b><br /><span className="text-muted">{t("consentHelp")}</span></span>
          </label>
        )}
      </div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      <div className="flex flex-wrap gap-2">
        {isNew ? <Submit className="w-full sm:w-auto">{t("create")}</Submit> : (
          <>
            <Submit variant="ghost">{t("save")}</Submit>
            <Submit name="next" value="1">{t("saveNext")}</Submit>
          </>
        )}
      </div>
    </form>
  );
}
