import { and, asc, eq } from "drizzle-orm";
import { db } from "./db";
import { catalogItems, packages } from "./db/schema";
import { parseJson } from "@/lib/json";
import type { CatalogAttrs, CatalogType, PackageDefaults, PriceItem } from "@/domain/types";

export type CatalogRow = typeof catalogItems.$inferSelect;
export type PackageRow = typeof packages.$inferSelect;

/** MariaDB JSON columns can come back as strings. */
export function normItem(r: CatalogRow): CatalogRow {
  return { ...r, attrs: parseJson<CatalogAttrs>(r.attrs, {}), images: parseJson<string[]>(r.images, []) };
}

export function normPackage(p: PackageRow): PackageRow {
  return { ...p, copy: parseJson(p.copy, {}), defaults: parseJson<PackageDefaults>(p.defaults, { selections: {} }) };
}

export function toPriceItem(r: CatalogRow): PriceItem {
  return { id: r.id, type: r.type, name: r.name, price: Number(r.price), cost: r.cost == null ? null : Number(r.cost), attrs: r.attrs, renderDescription: r.renderDescription, images: r.images };
}

export async function listCatalog(opts: { type?: CatalogType; activeOnly?: boolean } = {}) {
  const where = and(opts.type ? eq(catalogItems.type, opts.type) : undefined, opts.activeOnly ? eq(catalogItems.active, true) : undefined);
  const rows = await db.select().from(catalogItems).where(where).orderBy(asc(catalogItems.type), asc(catalogItems.sort), asc(catalogItems.name));
  return rows.map(normItem);
}

export async function getCatalogItem(id: number) {
  const [r] = await db.select().from(catalogItems).where(eq(catalogItems.id, id));
  return r ? normItem(r) : null;
}

/** Every item (active or not), so older projects still price items that were later deactivated. */
export async function allPriceItems(): Promise<PriceItem[]> {
  return (await listCatalog()).map(toPriceItem);
}

export async function listPackages(activeOnly = false) {
  const rows = await db.select().from(packages).where(activeOnly ? eq(packages.active, true) : undefined).orderBy(asc(packages.sort));
  return rows.map(normPackage);
}

export async function getPackage(id: number | null | undefined) {
  if (!id) return null;
  const [p] = await db.select().from(packages).where(eq(packages.id, id));
  return p ? normPackage(p) : null;
}
