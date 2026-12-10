import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { getSettings } from "@/server/settings";
import { savePricingAction, saveWebSettingsAction } from "@/server/actions/admin";
import { PricingForm, WebForm } from "@/components/admin/settings-forms";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

export default async function SettingsPage() {
  await requireAdmin();
  const [{ pricing, web }, t, people] = await Promise.all([
    getSettings(), getTranslations("admin.settings"),
    db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.active, true)),
  ]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("title")}</h1>
      <div className="mb-6"><WebForm w={web} users={people} link={`${process.env.APP_URL}/start`} action={saveWebSettingsAction} /></div>
      <PricingForm s={pricing} action={savePricingAction} />
    </div>
  );
}
