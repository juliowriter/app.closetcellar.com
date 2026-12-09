"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { updateProfileAction, changePasswordAction } from "@/server/actions/auth";
import { Submit } from "@/components/ui/submit";
import { LOCALES, LOCALE_NAMES } from "@/i18n/locales";

export function ProfileForm({ name, phone, locale }: { name: string; phone: string; locale: string }) {
  const t = useTranslations("account");
  const [state, action] = useActionState(updateProfileAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-5">
      <p className="font-semibold">{t("profile")}</p>
      <div><label className="label" htmlFor="name">{t("name")}</label><input id="name" name="name" defaultValue={name} required className="input" /></div>
      <div><label className="label" htmlFor="phone">{t("phone")}</label><input id="phone" name="phone" type="tel" defaultValue={phone} className="input" /><p className="hint">{t("phoneHelp")}</p></div>
      <div><label className="label" htmlFor="locale">{t("language")}</label>
        <select key={String(locale)} id="locale" name="locale" defaultValue={locale} className="input">{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select></div>
      {state?.ok && <p className="text-sm text-emerald-700">{t("saved")}</p>}
      {state?.error && <p className="text-sm text-red-700">{t("error")}</p>}
      <Submit>{t("save")}</Submit>
    </form>
  );
}

export function PasswordForm() {
  const t = useTranslations("account");
  const ta = useTranslations("auth");
  const [state, action] = useActionState(changePasswordAction, undefined);
  return (
    <form action={action} className="card space-y-4 p-5">
      <p className="font-semibold">{t("password")}</p>
      <div><label className="label" htmlFor="current">{t("currentPassword")}</label><input id="current" name="current" type="password" autoComplete="current-password" required className="input" /></div>
      <div><label className="label" htmlFor="password">{t("newPassword")}</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required className="input" /><p className="hint">{ta("passwordHint")}</p></div>
      {state?.ok && <p className="text-sm text-emerald-700">{t("passwordChanged")}</p>}
      {state?.error && <p className="text-sm text-red-700">{ta(`errors.${state.error}`)}</p>}
      <Submit variant="ghost">{t("changePassword")}</Submit>
    </form>
  );
}
