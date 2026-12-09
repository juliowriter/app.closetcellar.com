import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { logoutAction } from "@/server/actions/auth";
import { ProfileForm, PasswordForm } from "./forms";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const s = await requireSession();
  const t = await getTranslations("account");
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="h1">{t("title")}</h1>
        <p className="text-sm text-muted">{s.user.email} · {t(`role.${s.user.role}`)}</p>
      </div>
      <ProfileForm name={s.user.name} phone={s.user.phone ?? ""} locale={s.user.locale} />
      <PasswordForm />
      <form action={logoutAction}><button type="submit" className="btn-danger w-full"><LogOut className="size-4" />{t("signOut")}</button></form>
    </div>
  );
}
