"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { catalogItems, packages, projects, referenceImages, users, CATALOG_TYPES, LANGS, ROLES } from "../db/schema";
import { adminOrThrow } from "../auth/require";
import { logoutEverywhere } from "../auth/session";
import { sendPasswordEmail } from "../auth/tokens";
import { getCatalogItem, getPackage, listPackages } from "../catalog";
import { removeItemFromSelections, selectionIds } from "@/domain/selections";
import { parseJson } from "@/lib/json";
import { getSettings, saveSetting } from "../settings";
import { putImage } from "../storage";
import { CELLAR_TYPES, type CatalogAttrs, type CatalogType, type PackageDefaults, type PricingSettings, type RefTags, type Selections } from "@/domain/types";

export type AdminState = { error?: string; ok?: boolean } | undefined;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numOrU = (fd: FormData, k: string) => { const v = str(fd, k).replace(",", "."); return v === "" ? undefined : Number(v); };
const bool = (fd: FormData, k: string) => fd.get(k) === "on";
const idOrNull = (fd: FormData, k: string) => { const v = Number(str(fd, k)); return v > 0 ? v : null; };

function attrsFromForm(type: CatalogType, fd: FormData): CatalogAttrs {
  // Purchasing details (admin only) apply to every type; empty values are dropped.
  const purchase: CatalogAttrs = { supplier: str(fd, "supplier") || undefined, sku: str(fd, "sku") || undefined, productUrl: str(fd, "productUrl").slice(0, 500) || undefined };
  return { ...typeAttrsFromForm(type, fd), ...purchase };
}

function typeAttrsFromForm(type: CatalogType, fd: FormData): CatalogAttrs {
  switch (type) {
    case "wood": return { colorFamily: str(fd, "colorFamily") };
    case "rack": return {
      rackType: (str(fd, "rackType") || "peg") as CatalogAttrs["rackType"], finish: str(fd, "finish"),
      bottlesPerUnit: numOrU(fd, "bottlesPerUnit"), unitWidthIn: numOrU(fd, "unitWidthIn"), unitHeightIn: numOrU(fd, "unitHeightIn"), depthIn: numOrU(fd, "depthIn"),
    };
    case "display": return { caseColor: str(fd, "caseColor"), shape: (str(fd, "shape") || "square") as CatalogAttrs["shape"] };
    case "door": return { doorType: (str(fd, "doorType") || "glass") as CatalogAttrs["doorType"], frameColor: str(fd, "frameColor"), handle: str(fd, "handle"), sizes: str(fd, "sizes"), climateReady: bool(fd, "climateReady"), doorHeightIn: [80, 96].includes(Number(str(fd, "doorHeightIn"))) ? Number(str(fd, "doorHeightIn")) : undefined, sidePanelPrice: numOrU(fd, "sidePanelPrice"), sidePanelCost: numOrU(fd, "sidePanelCost") };
    case "lighting": return { lightType: (str(fd, "lightType") || "led_strip") as CatalogAttrs["lightType"] };
    case "cooling": return { maxCuFt: numOrU(fd, "maxCuFt"), needsElectrician: bool(fd, "needsElectrician") };
    case "addon": return {
      basis: (str(fd, "basis") || "flat") as CatalogAttrs["basis"], code: str(fd, "code") as CatalogAttrs["code"],
      platformHeightIn: numOrU(fd, "platformHeightIn"), defaultQty: numOrU(fd, "defaultQty"),
    };
  }
}

export async function saveCatalogItemAction(id: number | null, _: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const type = z.enum(CATALOG_TYPES).parse(fd.get("type"));
  const name = str(fd, "name");
  if (!name) return { error: "name_required" };
  const price = numOrU(fd, "price") ?? 0;
  const cost = numOrU(fd, "cost");
  if (!Number.isFinite(price) || price < 0 || (cost != null && (!Number.isFinite(cost) || cost < 0))) return { error: "bad_number" };
  const attrs = attrsFromForm(type, fd);
  for (const v of Object.values(attrs)) if (typeof v === "number" && !Number.isFinite(v)) return { error: "bad_number" };
  if (attrs.productUrl) {
    try { if (!/^https?:$/.test(new URL(attrs.productUrl).protocol)) return { error: "bad_url" }; } catch { return { error: "bad_url" }; }
  }
  const values = {
    type, name: name.slice(0, 160), price, cost: cost ?? null, attrs,
    renderDescription: str(fd, "renderDescription").slice(0, 400), active: bool(fd, "active"), sort: numOrU(fd, "sort") ?? 0, placeholder: bool(fd, "placeholder"),
  };
  if (id) {
    await db.update(catalogItems).set(values).where(eq(catalogItems.id, id));
  } else {
    const [r] = await db.insert(catalogItems).values({ ...values, images: [] }).$returningId();
    id = r.id;
  }
  const files = fd.getAll("images").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length) {
    const item = await getCatalogItem(id);
    const keys = [...(item?.images ?? [])];
    for (const f of files) keys.push((await putImage(`catalog/${id}`, Buffer.from(await f.arrayBuffer()), { max: 1600 })).fileKey);
    await db.update(catalogItems).set({ images: keys }).where(eq(catalogItems.id, id));
  }
  revalidatePath("/admin/catalog");
  if (fd.get("_new")) redirect(`/admin/catalog/${id}`);
  return { ok: true };
}

export async function catalogImageAction(id: number, key: string, op: "remove" | "main") {
  await adminOrThrow();
  const item = await getCatalogItem(id);
  if (!item) return;
  let keys = item.images.filter((k) => k !== key);
  if (op === "main") keys = [key, ...keys];
  await db.update(catalogItems).set({ images: keys }).where(eq(catalogItems.id, id));
  revalidatePath(`/admin/catalog/${id}`);
}

export async function duplicateCatalogItemAction(id: number) {
  await adminOrThrow();
  const item = await getCatalogItem(id);
  if (!item) return;
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = item;
  void _id; void _c; void _u;
  const [r] = await db.insert(catalogItems).values({ ...rest, name: `${item.name} (copy)`, active: false }).$returningId();
  redirect(`/admin/catalog/${r.id}`);
}

export interface CatalogUsage { packages: string[]; draftProjects: number; sentProjects: number }

/** Where an item is used, for the delete confirmation. */
export async function catalogUsageAction(id: number): Promise<CatalogUsage> {
  await adminOrThrow();
  const pkgs = (await listPackages()).filter((p) => selectionIds(p.defaults.selections).includes(id)).map((p) => p.name);
  const rows = await db.select({ status: projects.status, selections: projects.selections }).from(projects);
  let draftProjects = 0, sentProjects = 0;
  for (const r of rows) {
    if (!selectionIds(parseJson<Selections>(r.selections, {})).includes(id)) continue;
    if (r.status === "draft") draftProjects++; else sentProjects++;
  }
  return { packages: pkgs, draftProjects, sentProjects };
}

/**
 * Soft delete: hides the item everywhere and clears it from package defaults.
 * Projects keep it (sent quotes are snapshots; drafts keep it until the seller changes it), so names and prices stay intact.
 */
export async function deleteCatalogItemAction(id: number) {
  await adminOrThrow();
  const item = await getCatalogItem(id);
  if (!item) redirect("/admin/catalog");
  for (const p of await listPackages()) {
    if (!selectionIds(p.defaults.selections).includes(id)) continue;
    await db.update(packages).set({ defaults: { ...p.defaults, selections: removeItemFromSelections(p.defaults.selections, id) } }).where(eq(packages.id, p.id));
  }
  await db.update(catalogItems).set({ deletedAt: new Date(), active: false }).where(eq(catalogItems.id, id));
  revalidatePath("/admin", "layout");
  redirect(`/admin/catalog?type=${item.type}`);
}

// ---------- Packages ----------

export async function savePackageAction(id: number, _: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const pkg = await getPackage(id);
  if (!pkg) return { error: "not_found" };
  const copy: Record<string, { summary: string; includes: string[] }> = {};
  for (const l of LANGS) {
    copy[l] = { summary: str(fd, `summary_${l}`), includes: str(fd, `includes_${l}`).split("\n").map((x) => x.trim()).filter(Boolean) };
  }
  const defaults: PackageDefaults = {
    selections: {
      woodSidesId: idOrNull(fd, "d_woodSidesId"), woodBackId: idOrNull(fd, "d_woodBackId"), woodCeilingId: idOrNull(fd, "d_woodCeilingId"),
      rackId: idOrNull(fd, "d_rackId"),
      doorId: idOrNull(fd, "d_doorId"), displayId: idOrNull(fd, "d_displayId"), lightingId: idOrNull(fd, "d_lightingId"),
      floor: (str(fd, "d_floor") || "none") as "none" | "flat" | "elevated",
      addons: fd.getAll("d_addons").map((v) => ({ id: Number(v), qty: 0 })).filter((a) => a.id > 0),
    },
  };
  const minPrice = numOrU(fd, "minPrice") ?? 0;
  if (!Number.isFinite(minPrice)) return { error: "bad_number" };
  await db.update(packages).set({
    name: str(fd, "name") || pkg.name, minPrice, climate: bool(fd, "climate"), installDays: str(fd, "installDays").slice(0, 40) || "1–2",
    active: bool(fd, "active"), sort: numOrU(fd, "sort") ?? 0, copy, defaults,
  }).where(eq(packages.id, id));
  revalidatePath("/admin/packages");
  return { ok: true };
}

// ---------- Settings ----------

export async function savePricingAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const n = (k: string, min = 0, max = 100000) => { const v = numOrU(fd, k); if (v == null || !Number.isFinite(v) || v < min || v > max) throw new Error(k); return v; };
  try {
    await saveSetting("pricing", {
      wastePct: n("wastePct", 0, 100), markupPct: n("markupPct", 0, 500),
      roundingRule: z.enum(["none", "nearest_1", "nearest_10", "nearest_50", "nearest_100", "up_99"]).parse(str(fd, "roundingRule")),
      tripFee: n("tripFee"), depositPct: n("depositPct", 0, 100), maxDiscountPct: n("maxDiscountPct", 0, 100),
      quoteValidityDays: Math.round(n("quoteValidityDays", 1, 365)),
      rackVerticalClearanceIn: n("rackVerticalClearanceIn", 0, 48), rackWallClearanceIn: n("rackWallClearanceIn", 0, 24),
      ceilingAboveDoorIn: n("ceilingAboveDoorIn", 0, 60),
      cellarTypes: Object.fromEntries(CELLAR_TYPES.map((p) => [p, {
        widthIn: n(`sp_${p}_widthIn`, 12, 600), depthIn: n(`sp_${p}_depthIn`, 12, 240), doorWidthIn: n(`sp_${p}_doorWidthIn`, 12, 120),
        ...(p === "wide" ? { panelWidthIn: n("sp_wide_panelWidthIn", 6, 120) } : {}),
      }])) as PricingSettings["cellarTypes"],
    });
  } catch (e) {
    return { error: e instanceof Error ? `bad:${e.message}` : "bad_number" };
  }
  revalidatePath("/admin/settings");
  return { ok: true };
}

export async function saveRenderSettingsAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const { render } = await getSettings();
  let params: Record<string, unknown>;
  try { params = JSON.parse(str(fd, "params") || "{}"); } catch { return { error: "bad_json" }; }
  if (typeof params !== "object" || Array.isArray(params) || params === null) return { error: "bad_json" };
  const model = str(fd, "model");
  if (!/^[\w.-]+\/[\w.-]+$/.test(model)) return { error: "bad_model" };
  const num = (k: string) => { const v = numOrU(fd, k); return v != null && Number.isFinite(v) && v >= 0 ? v : null; };
  const cost = num("costPerImageUsd"), cap = num("monthlyCapUsd"), max = num("maxPerProject");
  if (cost == null || cap == null || max == null) return { error: "bad_number" };
  const tpl = str(fd, "promptTemplate");
  await saveSetting("render", {
    ...render, model, params, costPerImageUsd: cost, monthlyCapUsd: cap, maxPerProject: Math.max(1, Math.round(max)),
    sellerImages: str(fd, "sellerImages") === "closed" ? "closed" : "pair", webImages: str(fd, "webImages") === "pair" ? "pair" : "closed",
    promptTemplate: tpl || render.promptTemplate, labelText: str(fd, "labelText").slice(0, 60) || "Concept rendering",
  });
  revalidatePath("/admin/rendering");
  return { ok: true };
}

export async function saveWebSettingsAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const { web } = await getSettings();
  const int = (k: string, max: number) => { const v = numOrU(fd, k); return v != null && Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null; };
  const perIp = int("maxEstimatesPerIpPerDay", 100), perEmail = int("maxRenderPairsPerEmail30d", 10);
  if (perIp == null || perEmail == null) return { error: "bad_number" };
  const ownerRaw = str(fd, "leadOwnerUserId");
  let owner: number | null = null;
  if (ownerRaw) {
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, Number(ownerRaw)), eq(users.active, true)));
    if (!u) return { error: "bad_user" };
    owner = u.id;
  }
  await saveSetting("web", { ...web, enabled: fd.get("enabled") === "on", leadOwnerUserId: owner, maxEstimatesPerIpPerDay: perIp, maxRenderPairsPerEmail30d: perEmail });
  revalidatePath("/admin/settings");
  return { ok: true };
}

export async function resetPromptTemplateAction() {
  await adminOrThrow();
  const { render } = await getSettings();
  const { DEFAULT_PROMPT_TEMPLATE } = await import("@/domain/prompt");
  await saveSetting("render", { ...render, promptTemplate: DEFAULT_PROMPT_TEMPLATE });
  revalidatePath("/admin/rendering");
}

// ---------- Users ----------

export async function inviteUserAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const p = z.object({ name: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email(), role: z.enum(ROLES), locale: z.enum(LANGS) })
    .safeParse({ name: fd.get("name"), email: fd.get("email"), role: fd.get("role"), locale: fd.get("locale") });
  if (!p.success) return { error: "invalid" };
  const [existing] = await db.select().from(users).where(eq(users.email, p.data.email));
  if (existing) return { error: "exists" };
  const [r] = await db.insert(users).values({ ...p.data, active: true }).$returningId();
  const res = await sendPasswordEmail({ id: r.id, ...p.data }, "invite");
  revalidatePath("/admin/users");
  return res.ok ? { ok: true } : { error: "email_failed" };
}

export async function resendInviteAction(userId: number) {
  await adminOrThrow();
  const [u] = await db.select().from(users).where(eq(users.id, userId));
  if (u) await sendPasswordEmail(u, u.passwordHash ? "reset" : "invite");
}

export async function updateUserAction(userId: number, patch: { role?: "admin" | "seller"; active?: boolean }) {
  const s = await adminOrThrow();
  if (userId === s.user.id) throw new Error("cannot_change_self");
  const data = z.object({ role: z.enum(ROLES).optional(), active: z.boolean().optional() }).parse(patch);
  await db.update(users).set(data).where(eq(users.id, userId));
  if (data.active === false || data.role) await logoutEverywhere(userId);
  revalidatePath("/admin/users");
}

// ---------- Reference library ----------

function tagsFromForm(fd: FormData): RefTags {
  return { location: str(fd, "location") || undefined, woodId: idOrNull(fd, "woodId"), rackFinish: str(fd, "rackFinish") || undefined, packageCode: str(fd, "packageCode") || undefined,
    template: fd.get("template") === "on" || undefined,
    size: (CELLAR_TYPES as readonly string[]).includes(str(fd, "size")) ? (str(fd, "size") as RefTags["size"]) : undefined,
    doorState: fd.get("template") === "on" ? (str(fd, "doorState") === "open" ? "open" : "closed") : undefined,
    role: fd.get("cooling") === "on" ? "cooling" : undefined };
}

export async function uploadLibraryAction(_: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return { error: "no_files" };
  const kind = str(fd, "kind") === "real" ? "real" : "concept";
  for (const f of files) {
    const img = await putImage("library", Buffer.from(await f.arrayBuffer()), { max: 2048, quality: 88 });
    await db.insert(referenceImages).values({ title: str(fd, "title").slice(0, 160), fileKey: img.fileKey, thumbKey: img.thumbKey, kind, tags: tagsFromForm(fd) });
  }
  revalidatePath("/admin/library");
  revalidatePath("/library");
  return { ok: true };
}

export async function updateLibraryAction(id: number, _: AdminState, fd: FormData): Promise<AdminState> {
  await adminOrThrow();
  await db.update(referenceImages).set({
    title: str(fd, "title").slice(0, 160), kind: str(fd, "kind") === "real" ? "real" : "concept", tags: tagsFromForm(fd), active: bool(fd, "active"),
  }).where(eq(referenceImages.id, id));
  revalidatePath("/admin/library");
  revalidatePath("/library");
  return { ok: true };
}
