import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Plus } from "lucide-react";
import { requireAdmin } from "@/server/auth/require";
import { listCatalog } from "@/server/catalog";
import { fileUrl } from "@/server/storage";
import { CATALOG_TYPES } from "@/server/db/schema";
import type { CatalogType } from "@/domain/types";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export default async function CatalogPage({ searchParams }: { searchParams: Promise<{ type?: string; placeholder?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const type = (CATALOG_TYPES as readonly string[]).includes(sp.type ?? "") ? (sp.type as CatalogType) : "wood";
  const onlyPlaceholder = sp.placeholder === "1";
  const [rows, t, tt, locale] = await Promise.all([listCatalog(onlyPlaceholder ? {} : { type }), getTranslations("admin.catalog"), getTranslations("catalogType"), getLocale()]);
  const list = onlyPlaceholder ? rows.filter((r) => r.placeholder) : rows;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="h1">{t("title")}</h1>
        <Link href={`/admin/catalog/new?type=${type}`} className="btn-primary"><Plus className="size-4" />{t("add", { type: tt(type) })}</Link>
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4">
        {CATALOG_TYPES.map((ct) => <Link key={ct} href={`/admin/catalog?type=${ct}`} className={cn("chip shrink-0 px-3 py-1.5", !onlyPlaceholder && ct === type && "chip-on")}>{tt(ct)}</Link>)}
        <Link href="/admin/catalog?placeholder=1" className={cn("chip shrink-0 px-3 py-1.5", onlyPlaceholder && "chip-on")}>{t("placeholders")}</Link>
      </div>
      <ul className="card divide-y divide-line">
        {list.map((r) => (
          <li key={r.id}>
            <Link href={`/admin/catalog/${r.id}`} className="flex items-center gap-3 p-3 hover:bg-cream/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.images[0] ? <img src={fileUrl(r.images[0])} alt="" className="size-12 rounded-lg object-cover" /> : <span className="size-12 rounded-lg bg-cream" />}
              <div className="min-w-0 flex-1">
                <p className={cn("truncate font-medium", !r.active && "text-muted line-through")}>{r.name}</p>
                <p className="truncate text-xs text-muted">{onlyPlaceholder ? `${tt(r.type)} · ` : ""}{r.renderDescription}</p>
              </div>
              {r.placeholder && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">{t("placeholder")}</span>}
              <div className="text-right text-sm">
                <p className="font-semibold">{money(Number(r.price), locale, true)}</p>
                <p className="text-xs text-muted">{r.cost != null ? `${t("cost")} ${money(Number(r.cost), locale, true)}` : t("noCost")}</p>
              </div>
            </Link>
          </li>
        ))}
        {list.length === 0 && <li className="p-6 text-center text-muted">{t("empty")}</li>}
      </ul>
    </div>
  );
}
