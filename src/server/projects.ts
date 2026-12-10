import { and, desc, eq, inArray, isNull, sql, isNotNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "./db";
import { clients, photos, projects, quotes, renderings, users } from "./db/schema";
import { allPriceItems, getPackage, listPackages } from "./catalog";
import { getSettings } from "./settings";
import { priceQuote, publicQuote } from "@/domain/pricing";
import { parseJson } from "@/lib/json";
import type { Measurements, PriceSnapshot, QuoteResult, Selections, PackageDefaults } from "@/domain/types";
import type { Session } from "./auth/session";

export type ProjectRow = typeof projects.$inferSelect;
export type ClientRow = typeof clients.$inferSelect;
export type QuoteRow = typeof quotes.$inferSelect;
export type RenderingRow = typeof renderings.$inferSelect;
export type PhotoRow = typeof photos.$inferSelect;

export function normProject(p: ProjectRow): ProjectRow {
  return { ...p, measurements: parseJson<Measurements>(p.measurements, {}), selections: parseJson<Selections>(p.selections, {}) };
}

export function normQuote(q: QuoteRow): QuoteRow {
  return { ...q, result: parseJson<QuoteResult>(q.result, {} as QuoteResult), snapshot: parseJson<PriceSnapshot>(q.snapshot, {} as PriceSnapshot) };
}

export function normRendering(r: RenderingRow): RenderingRow {
  return { ...r, params: parseJson(r.params, {}) };
}

/** Sellers see their own projects; admin sees all. */
export async function listProjects(s: Session, status?: string) {
  const where = and(
    s.isAdmin ? undefined : eq(projects.sellerId, s.user.id),
    status === "visit" ? isNotNull(projects.visitRequestedAt)
      : status === "web" ? eq(projects.source, "web")
      : status && status !== "all" ? eq(projects.status, status as ProjectRow["status"]) : undefined,
  );
  const rows = await db.select({ p: projects, c: clients, seller: users.name }).from(projects)
    .innerJoin(clients, eq(clients.id, projects.clientId))
    .innerJoin(users, eq(users.id, projects.sellerId))
    .where(where).orderBy(desc(projects.updatedAt)).limit(300);
  const ids = rows.map((r) => r.p.id);
  const doorPhotos = ids.length
    ? await db.select({ projectId: photos.projectId, thumbKey: photos.thumbKey, shotType: photos.shotType }).from(photos).where(and(inArray(photos.projectId, ids), inArray(photos.shotType, ["door", "door_open"])))
    : [];
  const totals = ids.length
    ? await db.select({ projectId: quotes.projectId, total: quotes.total, version: quotes.version }).from(quotes).where(inArray(quotes.projectId, ids))
    : [];
  return rows.map((r) => ({
    project: normProject(r.p), client: r.c, seller: r.seller,
    thumbKey: (doorPhotos.find((d) => d.projectId === r.p.id && d.shotType === "door") ?? doorPhotos.find((d) => d.projectId === r.p.id))?.thumbKey ?? null,
    lastTotal: totals.filter((t) => t.projectId === r.p.id).sort((a, b) => b.version - a.version)[0]?.total ?? null,
  }));
}

export async function getProject(id: number, s: Session) {
  const [row] = await db.select({ p: projects, c: clients }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(eq(projects.id, id));
  if (!row) notFound();
  if (!s.isAdmin && row.p.sellerId !== s.user.id) notFound();
  return { project: normProject(row.p), client: row.c };
}

export async function getProjectByToken(token: string) {
  if (!/^[\w-]{10,32}$/.test(token)) return null;
  const [row] = await db.select({ p: projects, c: clients }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(eq(projects.publicToken, token));
  return row ? { project: normProject(row.p), client: row.c } : null;
}

export async function projectPhotos(projectId: number) {
  return db.select().from(photos).where(eq(photos.projectId, projectId)).orderBy(photos.id);
}

export async function projectRenderings(projectId: number, opts: { includeDeleted?: boolean } = {}) {
  const rows = await db.select().from(renderings)
    .where(and(eq(renderings.projectId, projectId), opts.includeDeleted ? undefined : isNull(renderings.deletedAt)))
    .orderBy(desc(renderings.id));
  return rows.map(normRendering);
}

export async function projectQuotes(projectId: number) {
  return (await db.select().from(quotes).where(eq(quotes.projectId, projectId)).orderBy(desc(quotes.version))).map(normQuote);
}

export async function latestSentQuote(projectId: number) {
  const [q] = await db.select().from(quotes).where(and(eq(quotes.projectId, projectId), sql`${quotes.sentAt} IS NOT NULL`)).orderBy(desc(quotes.version)).limit(1);
  return q ? normQuote(q) : null;
}

/** Live quote from today's catalog and settings (used while the project is being built). */
export async function liveQuote(p: ProjectRow, opts: { admin: boolean }) {
  const [items, { pricing }, pkg] = await Promise.all([allPriceItems(), getSettings(), getPackage(p.packageId)]);
  const pkgInfo = pkg ? { id: pkg.id, code: pkg.code, name: pkg.name, climate: pkg.climate, minPrice: Number(pkg.minPrice), includeCodes: pkg.defaults.includeCodes } : null;
  const input = { measurements: p.measurements ?? {}, selections: p.selections ?? {}, items, pkg: pkgInfo, settings: pricing, discountPct: Number(p.discountPct) };
  const result = priceQuote(input);
  const usedIds = new Set(result.lines.map((l) => l.itemId).filter(Boolean));
  const snapshot: PriceSnapshot = {
    items: items.filter((i) => usedIds.has(i.id)), settings: pricing, package: pkgInfo,
    measurements: input.measurements, selections: input.selections, discountPct: input.discountPct,
  };
  return { result: opts.admin ? result : publicQuote(result), fullResult: result, snapshot, pkg, items, pricing };
}

export function defaultsFor(d: PackageDefaults | undefined, current: Selections): Selections {
  return { ...current, ...(d?.selections ?? {}) };
}

export { listPackages };
