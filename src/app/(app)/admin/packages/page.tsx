import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { listPackages } from "@/server/catalog";
import { money } from "@/lib/format";

export default async function PackagesAdmin() {
  await requireAdmin();
  const [pkgs, t, locale] = await Promise.all([listPackages(), getTranslations("admin.packages"), getLocale()]);
  return (
    <div className="space-y-4">
      <h1 className="h1">{t("title")}</h1>
      <ul className="card divide-y divide-line">
        {pkgs.map((p) => (
          <li key={p.id}><Link href={`/admin/packages/${p.id}`} className="flex items-center justify-between p-4 hover:bg-cream/50">
            <span className="font-medium">{p.name}{!p.active && <span className="ml-2 text-xs text-muted">({t("inactive")})</span>}</span>
            <span className="text-sm text-muted">{t("min")} {money(Number(p.minPrice), locale)}</span>
          </Link></li>
        ))}
      </ul>
    </div>
  );
}
