"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { syncCommission } from "../affiliates";
import { db } from "../db";
import { checkEmail } from "../email-check";
import { clients, photos, projects, quoteEvents, STATUSES, LOCATIONS, SHOT_TYPES } from "../db/schema";
import { sessionOrThrow } from "../auth/require";
import type { Session } from "../auth/session";
import { getProject, liveQuote, projectPhotos } from "../projects";
import { finalizeQuote } from "../quotes";
import { getPackage, listCatalog, toPriceItem } from "../catalog";
import { getSettings } from "../settings";
import { newSlug } from "../ids";
import { putImage } from "../storage";
import { sendEmail } from "../email";
import { quoteEmail } from "../quote-email";
import { CELLAR_TYPES, LIGHT_COLORS, type Measurements, type Selections } from "@/domain/types";
import { doorHeightOf, matchDoor, typeMeasurements } from "@/domain/pricing";

const LANGS = ["en", "pt", "es"] as const;

async function owned(projectId: number): Promise<{ s: Session; project: Awaited<ReturnType<typeof getProject>>["project"]; client: Awaited<ReturnType<typeof getProject>>["client"] }> {
  const s = await sessionOrThrow();
  const { project, client } = await getProject(projectId, s);
  return { s, project, client };
}

const touch = (id: number) => revalidatePath(`/projects/${id}`, "layout");

const clientSchema = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).optional(),
  email: z.union([z.literal(""), z.string().trim().email().max(190)]).optional(),
  address: z.string().trim().max(300).optional(),
  language: z.enum(LANGS),
  location: z.enum(LOCATIONS),
  notes: z.string().trim().max(4000).optional(),
});

function readClient(fd: FormData) {
  return clientSchema.safeParse({
    name: fd.get("name"), phone: fd.get("phone") || undefined, email: fd.get("email") || "",
    address: fd.get("address") || undefined, language: fd.get("language"), location: fd.get("location"), notes: fd.get("notes") || undefined,
  });
}

export type ActionState = { error?: string; ok?: boolean } | undefined;

export async function createProjectAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await sessionOrThrow();
  const p = readClient(fd);
  if (!p.success) return { error: p.error.issues[0]?.path[0] === "email" ? "bad_email" : "missing_name" };
  const d = p.data;
  const [c] = await db.insert(clients).values({ name: d.name, phone: d.phone ?? null, email: d.email || null, address: d.address ?? null, language: d.language }).$returningId();
  const [pr] = await db.insert(projects).values({
    clientId: c.id, sellerId: s.user.id, location: d.location, notes: d.notes ?? null,
    publicToken: newSlug(20), measurements: {}, selections: { rackLayout: "sides", floor: "none" },
  }).$returningId();
  redirect(`/projects/${pr.id}/photos`);
}

export async function updateClientAction(projectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const { project } = await owned(projectId);
  const p = readClient(fd);
  if (!p.success) return { error: p.error.issues[0]?.path[0] === "email" ? "bad_email" : "missing_name" };
  const d = p.data;
  await db.update(clients).set({ name: d.name, phone: d.phone ?? null, email: d.email || null, address: d.address ?? null, language: d.language }).where(eq(clients.id, project.clientId));
  await db.update(projects).set({ location: d.location, notes: d.notes ?? null, libraryConsent: fd.get("consent") === "on" }).where(eq(projects.id, projectId));
  touch(projectId);
  if (fd.get("next")) redirect(`/projects/${projectId}/photos`);
  return { ok: true };
}

export async function uploadPhotoAction(projectId: number, fd: FormData): Promise<{ ok: boolean; error?: string }> {
  await owned(projectId);
  const shot = z.enum(SHOT_TYPES).safeParse(fd.get("shot"));
  const file = fd.get("file");
  if (!shot.success || !(file instanceof File) || file.size === 0) return { ok: false, error: "bad_upload" };
  if (file.size > 25 * 1024 * 1024) return { ok: false, error: "too_big" };
  const existing = await projectPhotos(projectId);
  if (existing.length >= 8) return { ok: false, error: "too_many" };
  try {
    const img = await putImage(`photos/${projectId}`, Buffer.from(await file.arrayBuffer()));
    // One door-closed and one door-open photo: replacing keeps renderings consistent.
    if (shot.data === "door" || shot.data === "door_open") await db.delete(photos).where(and(eq(photos.projectId, projectId), eq(photos.shotType, shot.data)));
    await db.insert(photos).values({ projectId, shotType: shot.data, fileKey: img.fileKey, thumbKey: img.thumbKey, width: img.width, height: img.height });
  } catch (e) {
    console.error("[photo] upload failed", e);
    return { ok: false, error: "bad_image" };
  }
  touch(projectId);
  return { ok: true };
}

export async function deletePhotoAction(projectId: number, photoId: number) {
  await owned(projectId);
  await db.delete(photos).where(and(eq(photos.id, photoId), eq(photos.projectId, projectId)));
  touch(projectId);
}

const numOpt = z.preprocess((v) => (v === "" || v == null ? undefined : Number(String(v).replace(",", "."))), z.number().positive().max(2000).optional());

/** Keep the project's door in step with its door height (e.g. switch to the 96" version of the same door). */
async function doorForHeight(sel: Selections | null | undefined, doorHeightIn: number | undefined, climate: boolean): Promise<Selections | null> {
  if (!sel?.doorId || !doorHeightIn) return null;
  const doors = (await listCatalog({ activeOnly: true })).map(toPriceItem).filter((i) => i.type === "door" && (!climate || i.attrs.climateReady));
  const id = matchDoor(sel.doorId, doors, doorHeightIn);
  return id && id !== sel.doorId ? { ...sel, doorId: id } : null;
}

export async function saveMeasurementsAction(projectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  const { project } = await owned(projectId);
  const p = z.object({
    widthIn: numOpt, depthIn: numOpt, doorWidthIn: numOpt, lowSideHeightIn: numOpt,
    floorType: z.string().trim().max(80).optional(), notes: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: "bad_number" };
  const site = { floorType: p.data.floorType, notes: p.data.notes, outletNearby: fd.get("outletNearby") === "on", shelvingToRemove: fd.get("shelvingToRemove") === "on" };
  // The type is always picked; measurements replace its standard size.
  const type = z.enum(CELLAR_TYPES).safeParse(fd.get("cellarType"));
  if (!type.success) return { error: "pick_size" };
  const { pricing } = await getSettings();
  // The cellar height comes from the door height (80 or 96 in).
  const doorH = doorHeightOf(fd.get("doorHeightIn"));
  const measured = fd.get("mode") !== "preset";
  if (measured && !(p.data.widthIn && p.data.depthIn)) return { error: "bad_number" };
  const m: Measurements = measured
    ? typeMeasurements(type.data, pricing, { ...p.data, ...site }, false, doorH)
    : typeMeasurements(type.data, pricing, site, true, doorH);
  const pkg = project.packageId ? await getPackage(project.packageId) : null;
  const selections = await doorForHeight(project.selections, m.doorHeightIn, !!pkg?.climate);
  await db.update(projects).set({ measurements: m, ...(selections ? { selections } : {}) }).where(eq(projects.id, projectId));
  touch(projectId);
  if (fd.get("next")) redirect(`/projects/${projectId}/package`);
  return { ok: true };
}

export async function choosePackageAction(projectId: number, packageId: number) {
  const { project } = await owned(projectId);
  const pkg = await getPackage(packageId);
  if (!pkg) throw new Error("no package");
  // Package pre-fills its defaults; keep anything the seller already chose that the package doesn't set.
  let selections: Selections = { ...project.selections, ...pkg.defaults.selections };
  if (!pkg.climate) selections.coolingId = null;
  selections = (await doorForHeight(selections, project.measurements?.doorHeightIn, pkg.climate)) ?? selections;
  await db.update(projects).set({ packageId, selections }).where(eq(projects.id, projectId));
  touch(projectId);
  redirect(`/projects/${projectId}/options`);
}

const selSchema = z.object({
  woodSidesId: z.number().int().nullable().optional(),
  woodBackId: z.number().int().nullable().optional(),
  woodCeilingId: z.number().int().nullable().optional(),
  rackId: z.number().int().nullable().optional(),
  rackLayout: z.enum(["sides", "sides_back", "right_back"]).optional(),
  lightColor: z.enum(LIGHT_COLORS).optional(),
  displayId: z.number().int().nullable().optional(),
  doorId: z.number().int().nullable().optional(),
  lightingId: z.number().int().nullable().optional(),
  coolingId: z.number().int().nullable().optional(),
  floor: z.enum(["none", "flat", "elevated"]).optional(),
  addons: z.array(z.object({ id: z.number().int(), qty: z.number().min(0).max(1000) })).max(30).optional(),
});

/** Save selections and return the new live quote (seller sees price only; admin sees cost). */
export async function updateSelectionsAction(projectId: number, patch: Selections) {
  const { s, project } = await owned(projectId);
  const p = selSchema.parse(patch);
  const selections = { ...project.selections, ...p };
  await db.update(projects).set({ selections }).where(eq(projects.id, projectId));
  touch(projectId);
  const { result } = await liveQuote({ ...project, selections }, { admin: s.isAdmin });
  return result;
}

export async function setDiscountAction(projectId: number, _: ActionState, fd: FormData): Promise<ActionState> {
  await owned(projectId);
  const { pricing } = await getSettings();
  const v = Number(String(fd.get("discount") ?? "0").replace(",", "."));
  if (!Number.isFinite(v) || v < 0) return { error: "bad_number" };
  await db.update(projects).set({ discountPct: Math.min(v, pricing.maxDiscountPct) }).where(eq(projects.id, projectId));
  touch(projectId);
  return { ok: true };
}

export async function setStatusAction(projectId: number, status: string) {
  await owned(projectId);
  const st = z.enum(STATUSES).parse(status);
  await db.update(projects).set({ status: st }).where(eq(projects.id, projectId));
  await db.insert(quoteEvents).values({ projectId, type: "status", data: { status: st } });
  await syncCommission(projectId).catch((e) => console.error("[affiliate] sync failed", e));
  touch(projectId);
  revalidatePath("/projects");
}

export async function finalizeQuoteAction(projectId: number) {
  const s = await sessionOrThrow();
  const q = await finalizeQuote(projectId, s);
  touch(projectId);
  revalidatePath("/projects");
  return { version: q.version, total: Number(q.total) };
}

export async function emailQuoteAction(projectId: number): Promise<{ ok: boolean; error?: string }> {
  const { s, project, client } = await owned(projectId);
  if (!client.email) return { ok: false, error: "no_email" };
  const q = await finalizeQuote(projectId, s);
  const { subject, html } = quoteEmail({ client, project, quote: q, seller: s.user });
  const r = await sendEmail(client.email, subject, html, projectId);
  await db.insert(quoteEvents).values({ projectId, type: "emailed", data: { ok: r.ok, to: client.email } });
  touch(projectId);
  return r.ok ? { ok: true } : { ok: false, error: "send_failed" };
}

export async function logShareAction(projectId: number, channel: "whatsapp" | "link" | "pdf") {
  await owned(projectId);
  await db.insert(quoteEvents).values({ projectId, type: "shared", data: { channel } });
}

export async function setConsentAction(projectId: number, consent: boolean) {
  await owned(projectId);
  await db.update(projects).set({ libraryConsent: consent }).where(eq(projects.id, projectId));
  touch(projectId);
}

export async function setStyleRefAction(projectId: number, refId: number | null) {
  await owned(projectId);
  await db.update(projects).set({ styleRefId: refId }).where(eq(projects.id, projectId));
  touch(projectId);
}

export async function deleteProjectAction(projectId: number) {
  const { s } = await owned(projectId);
  if (!s.isAdmin) throw new Error("forbidden");
  await db.update(projects).set({ status: "lost" }).where(eq(projects.id, projectId));
  await syncCommission(projectId).catch((e) => console.error("[affiliate] sync failed", e));
  revalidatePath("/projects");
  redirect("/projects");
}


/** Seller-side email check for a client (warning only; the seller can still save). */
export async function checkClientEmailAction(email: string): Promise<{ ok: boolean; reason?: string; suggestion?: string }> {
  await sessionOrThrow();
  const e = String(email ?? "").trim();
  if (!e) return { ok: true };
  const r = await checkEmail(e);
  return r.ok ? { ok: true } : { ok: false, reason: r.reason, suggestion: r.suggestion };
}
