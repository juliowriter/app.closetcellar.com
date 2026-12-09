"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { resetAction } from "@/server/actions/auth";
import { Submit } from "@/components/ui/submit";

export function ResetForm({ token, name, invite }: { token: string; name: string; invite: boolean }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(resetAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-6">
      <h1 className="h2">{invite ? t("welcome", { name }) : t("newPassword")}</h1>
      <input type="hidden" name="token" value={token} />
      <div><label className="label" htmlFor="password">{t("password")}</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" /><p className="hint">{t("passwordHint")}</p></div>
      <div><label className="label" htmlFor="confirm">{t("confirmPassword")}</label><input id="confirm" name="confirm" type="password" autoComplete="new-password" required className="input" /></div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      <Submit className="w-full">{t("savePassword")}</Submit>
    </form>
  );
}
