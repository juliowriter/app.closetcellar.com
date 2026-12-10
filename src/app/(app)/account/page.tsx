import { getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { eq } from "drizzle-orm";
import { createWebCodeAction, logoutAction } from "@/server/actions/auth";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { CopyLink } from "@/components/ui/copy-link";
import { ProfileForm, PasswordForm } from "./forms";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const s = await requireSession();
  const t = await getTranslations("account");
  const [me] = await db.select({ webCode: users.webCode }).from(users).where(eq(users.id, s.user.id));
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <div>
        <h1 className="h1">{t("title")}</h1>
        <p className="text-sm text-muted">{s.user.email} · {t(`role.${s.user.role}`)}</p>
      </div>
      <ProfileForm name={s.user.name} phone={s.user.phone ?? ""} locale={s.user.locale} />
      <PasswordForm />
      <section className="card space-y-2 p-5">
        <h2 className="h2">{t("webLink")}</h2>
        <p className="text-sm text-muted">{t("webLinkHelp")}</p>
        {me?.webCode
          ? <CopyLink url={`${process.env.APP_URL}/start?s=${me.webCode}`} share={t("webShare")} />
          : <form action={createWebCodeAction}><button type="submit" className="btn-primary">{t("webLinkCreate")}</button></form>}
      </section>
      <form action={logoutAction}><button type="submit" className="btn-danger w-full"><LogOut className="size-4" />{t("signOut")}</button></form>
    </div>
  );
}
