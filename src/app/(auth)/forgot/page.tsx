"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { forgotAction } from "@/server/actions/auth";
import { Submit } from "@/components/ui/submit";

export default function ForgotPage() {
  const t = useTranslations("auth");
  const [state, action] = useActionState(forgotAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-6">
      <h1 className="h2">{t("forgotTitle")}</h1>
      {state?.ok ? <p className="text-sm">{t("forgotSent")}</p> : (
        <>
          <p className="text-sm text-muted">{t("forgotHelp")}</p>
          <div><label className="label" htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" required className="input" /></div>
          <Submit className="w-full">{t("sendLink")}</Submit>
        </>
      )}
      <p className="text-center text-sm"><Link href="/login" className="text-wine-600 hover:underline">{t("backToSignIn")}</Link></p>
    </form>
  );
}
