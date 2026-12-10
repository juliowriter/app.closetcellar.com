import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "./db";
import { projects, quotes, quoteEvents } from "./db/schema";
import type { Session } from "./auth/session";
import { getProject, liveQuote, normQuote, type ClientRow, type ProjectRow } from "./projects";
import { listCatalog, toPriceItem } from "./catalog";
import { notify, emailSeller } from "./notify";
import { enqueue } from "@/worker/queue";
import { ESTIMATE_TERMS_VERSION } from "@/i18n/quote-copy";
import { applyChangeToSelections, clientOptions, repriceForClient, type ClientChange } from "@/domain/client-change";

export { clientOptions, type ClientChange };

/**
 * Lock the current live quote as a new version (price snapshot) unless the latest sent
 * version already matches it. Returns the version that the client link shows.
 */
export async function finalizeQuote(projectId: number, s: Session) {
  const { project } = await getProject(projectId, s); // access check
  return lockQuote(project);
}

/**
 * Snapshots the live price as the next quote version (no-op if nothing changed) and marks the project sent.
 * No access check: callers must have checked (seller session) or created the project (self-service estimate).
 */
export async function lockQuote(project: ProjectRow) {
  const projectId = project.id;
  const { fullResult, snapshot, pricing } = await liveQuote(project, { admin: true });
  const last = await latestQuote(projectId);
  const same = last && last.sentAt && Number(last.total) === fullResult.total &&
    JSON.stringify(last.snapshot.selections) === JSON.stringify(snapshot.selections) &&
    JSON.stringify(last.snapshot.measurements) === JSON.stringify(snapshot.measurements) &&
    last.snapshot.package?.id === snapshot.package?.id;
  if (same) return last;
  const version = (last?.version ?? 0) + 1;
  const now = new Date();
  const validUntil = new Date(now.getTime() + pricing.quoteValidityDays * 86400_000);
  await db.insert(quotes).values({ projectId, version, source: "seller", result: fullResult, snapshot, total: fullResult.total, sentAt: now, validUntil });
  if (project.status === "draft") await db.update(projects).set({ status: "sent" }).where(eq(projects.id, projectId));
  await db.insert(quoteEvents).values({ projectId, type: "sent", data: { version, total: fullResult.total } });
  return (await latestQuote(projectId))!;
}

export async function latestQuote(projectId: number) {
  const [q] = await db.select().from(quotes).where(eq(quotes.projectId, projectId)).orderBy(desc(quotes.version)).limit(1);
  return q ? normQuote(q) : null;
}

export async function clientCatalog() {
  const rows = await listCatalog({ includeDeleted: true });
  const all = rows.map(toPriceItem);
  const active = rows.filter((r) => r.active && !r.deletedAt).map(toPriceItem);
  return { all, active };
}

export async function applyClientChange(project: ProjectRow, client: ClientRow, change: ClientChange) {
  const last = await latestQuote(project.id);
  if (!last?.sentAt) throw new Error("not_sent");
  if (project.status !== "sent" || project.source === "web") throw new Error("locked");
  const { all, active } = await clientCatalog();
  const opts = clientOptions(active, all, last.snapshot.selections, last.snapshot);
  if (!opts[change.kind].some((i) => i.id === change.itemId)) throw new Error("not_allowed");

  const sel = applyChangeToSelections(last.snapshot.selections, change);
  const { result, snapshot } = repriceForClient(last.snapshot, all, sel);
  const version = last.version + 1;
  await db.insert(quotes).values({ projectId: project.id, version, source: "client", result, snapshot, total: result.total, sentAt: new Date(), validUntil: last.validUntil });
  await db.update(projects).set({ selections: sel }).where(eq(projects.id, project.id));
  const item = all.find((i) => i.id === change.itemId);
  const data = { kind: change.kind, itemId: change.itemId, name: item?.name, version, from: Number(last.total), to: result.total, client: client.name };
  await db.insert(quoteEvents).values({ projectId: project.id, type: "client_change", data });
  await notify(project.sellerId, project.id, "client_change", data);
  // One email per 15 minutes summarizing the client's changes.
  const bucket = Math.floor(Date.now() / 900_000);
  await enqueue("client_change_digest", { projectId: project.id, since: bucket * 900_000 }, new Date((bucket + 1) * 900_000), `ccd:${project.id}:${bucket}`);
  return { result, version };
}

export async function acceptQuote(project: ProjectRow, client: ClientRow) {
  const last = await latestQuote(project.id);
  if (!last?.sentAt) throw new Error("not_sent");
  if (project.source === "web") throw new Error("estimate_only"); // self-service estimates ask for a visit instead
  if (project.status !== "sent") return last;
  if (last.validUntil && last.validUntil < new Date()) throw new Error("expired");
  await db.update(quotes).set({ acceptedAt: new Date() }).where(eq(quotes.id, last.id));
  await db.update(projects).set({ status: "accepted" }).where(eq(projects.id, project.id));
  const data = { version: last.version, total: Number(last.total), client: client.name };
  await db.insert(quoteEvents).values({ projectId: project.id, type: "accepted", data: { ...data, termsVersion: ESTIMATE_TERMS_VERSION } });
  await notify(project.sellerId, project.id, "client_accept", data);
  const total = `$${Number(last.total).toLocaleString("en-US")}`;
  await emailSeller(project.sellerId,
    { en: `${client.name} accepted the quote`, pt: `${client.name} aceitou o orçamento`, es: `${client.name} aceptó la cotización` },
    { en: `${client.name} accepted quote v${last.version} for ${total}.`, pt: `${client.name} aceitou o orçamento v${last.version} de ${total}.`, es: `${client.name} aceptó la cotización v${last.version} por ${total}.` },
    `${process.env.APP_URL}/projects/${project.id}/send`, project.id).catch((e) => console.error("[accept] email", e));
  return last;
}

/** Log a client view (at most hourly); notify the seller on the first one. */
export async function recordView(project: ProjectRow, client: ClientRow) {
  const hourAgo = new Date(Date.now() - 3600_000);
  const [recent] = await db.select({ id: quoteEvents.id }).from(quoteEvents)
    .where(and(eq(quoteEvents.projectId, project.id), eq(quoteEvents.type, "viewed"), gte(quoteEvents.createdAt, hourAgo))).limit(1);
  if (recent) return;
  const [any] = await db.select({ id: quoteEvents.id }).from(quoteEvents).where(and(eq(quoteEvents.projectId, project.id), eq(quoteEvents.type, "viewed"))).limit(1);
  await db.insert(quoteEvents).values({ projectId: project.id, type: "viewed", data: {} });
  // Web estimates: the client opens it right after creating it; the seller already got a "web_lead" alert.
  if (!any && project.source !== "web") await notify(project.sellerId, project.id, "client_view", { client: client.name });
}
