"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { loginAction } from "@/server/actions/auth";
import { Submit } from "@/components/ui/submit";

export function LoginForm({ next }: { next?: string }) {
  const t = useTranslations("auth");
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-6">
      <h1 className="h2">{t("signIn")}</h1>
      <input type="hidden" name="next" value={next ?? ""} />
      <div><label className="label" htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" autoComplete="email" required className="input" /></div>
      <div><label className="label" htmlFor="password">{t("password")}</label><input id="password" name="password" type="password" autoComplete="current-password" required className="input" /></div>
      {state?.error && <p className="text-sm text-red-700">{t(`errors.${state.error}`)}</p>}
      <Submit className="w-full">{t("signIn")}</Submit>
      <p className="text-center text-sm"><Link href="/forgot" className="text-wine-600 underline-offset-2 hover:underline">{t("forgot")}</Link></p>
    </form>
  );
}
