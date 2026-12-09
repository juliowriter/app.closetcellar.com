"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import type { ActionState } from "@/server/actions/projects";

export function DiscountForm({ action, value, max }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; value: number; max: number }) {
  const t = useTranslations("quote");
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex items-end gap-2">
      <div className="flex-1">
        <label className="label" htmlFor="discount">{t("discount")}</label>
        <div className="relative"><input id="discount" name="discount" inputMode="decimal" defaultValue={value || ""} className="input pr-8" placeholder="0" /><span className="absolute inset-y-0 right-3 grid place-items-center text-muted">%</span></div>
        <p className="hint">{t("discountMax", { max })}</p>
      </div>
      <Submit variant="ghost" className="mb-5">{t("apply")}</Submit>
      {state?.error && <p className="text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
