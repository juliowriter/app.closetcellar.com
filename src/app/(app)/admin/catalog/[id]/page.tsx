import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ChevronLeft, Copy } from "lucide-react";
import { requireAdmin } from "@/server/auth/require";
import { getCatalogItem } from "@/server/catalog";
import { saveCatalogItemAction, duplicateCatalogItemAction } from "@/server/actions/admin";
import { fileUrl } from "@/server/storage";
import { CatalogForm } from "@/components/admin/catalog-form";
import { DeleteCatalogItem } from "@/components/admin/delete-item";

export default async function EditCatalogItem({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const item = await getCatalogItem(id);
  if (!item) notFound();
  const [t, tt] = await Promise.all([getTranslations("admin.catalog"), getTranslations("catalogType")]);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={`/admin/catalog?type=${item.type}`} className="flex items-center gap-1 text-sm text-muted"><ChevronLeft className="size-4" />{tt(item.type)}</Link>
        <div className="flex items-center gap-2">
          <form action={duplicateCatalogItemAction.bind(null, id)}><button className="btn-ghost py-1.5 text-xs"><Copy className="size-3.5" />{t("duplicate")}</button></form>
          <DeleteCatalogItem id={id} name={item.name} />
        </div>
      </div>
      <h1 className="h1 mb-4">{item.name}</h1>
      <CatalogForm action={saveCatalogItemAction.bind(null, id)}
        item={{ ...item, price: Number(item.price), cost: item.cost == null ? null : Number(item.cost), images: item.images.map((k) => ({ key: k, url: fileUrl(k) })) }} />
    </div>
  );
}
