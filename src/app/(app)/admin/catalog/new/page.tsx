import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { saveCatalogItemAction } from "@/server/actions/admin";
import { CatalogForm } from "@/components/admin/catalog-form";
import { CATALOG_TYPES } from "@/server/db/schema";
import type { CatalogType } from "@/domain/types";

export default async function NewCatalogItem({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requireAdmin();
  const tp = (await searchParams).type ?? "wood";
  const type = ((CATALOG_TYPES as readonly string[]).includes(tp) ? tp : "wood") as CatalogType;
  const [t, tt] = await Promise.all([getTranslations("admin.catalog"), getTranslations("catalogType")]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("add", { type: tt(type) })}</h1>
      <CatalogForm action={saveCatalogItemAction.bind(null, null)}
        item={{ type, name: "", price: 0, cost: null, renderDescription: "", active: true, sort: 0, placeholder: false, attrs: {}, images: [] }} />
    </div>
  );
}
