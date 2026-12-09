import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { getSettings } from "@/server/settings";
import { savePricingAction } from "@/server/actions/admin";
import { PricingForm } from "@/components/admin/settings-forms";

export default async function SettingsPage() {
  await requireAdmin();
  const [{ pricing }, t] = await Promise.all([getSettings(), getTranslations("admin.settings")]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("title")}</h1>
      <PricingForm s={pricing} action={savePricingAction} />
    </div>
  );
}
