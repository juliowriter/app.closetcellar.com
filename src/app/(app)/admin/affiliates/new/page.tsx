import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { listPackages } from "@/server/catalog";
import { createAffiliateAction } from "@/server/actions/affiliates";
import { AffiliateForm } from "@/components/admin/affiliate-form";

export default async function NewAffiliate() {
  await requireAdmin();
  const [pkgs, t] = await Promise.all([listPackages(true), getTranslations("admin.affiliates")]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("new")}</h1>
      <AffiliateForm action={createAffiliateAction} packages={pkgs.map((p) => ({ id: p.id, name: p.name }))}
        value={{ name: "", code: "", email: null, phone: null, language: "en", active: true, commissionMode: "percent", commissionPct: 0, commissionFixed: {}, notes: null }} />
    </div>
  );
}
