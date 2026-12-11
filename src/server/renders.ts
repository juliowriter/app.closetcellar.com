/**
 * Renderings. Each request makes one set: the door-closed image, then (if the set is a pair) the door-open image,
 * made from the finished door-closed image so both show the same scene. The closed image uses the cellar type's
 * reference photo (+ the client's door photo, the rack product photo, the cooling unit photo on Climate, a style reference).
 * Requests are queued as `render` jobs; the worker calls Replicate, stores the image, logs cost, then releases the open image.
 */
import { and, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import sharp from "sharp";
import { db } from "./db";
import { photos, projects, referenceImages, renderings } from "./db/schema";
import { getObject, putImage } from "./storage";
import { getSettings, imagesPerSet, type RenderImages, type RenderSettings } from "./settings";
import { allPriceItems, getPackage } from "./catalog";
import { normProject } from "./projects";
import { newId } from "./ids";
import { buildOpenPrompt, buildPrompt, type PromptImages } from "@/domain/prompt";
import { inferCellarType } from "@/domain/pricing";
import type { Measurements, Selections } from "@/domain/types";
import { pickCoolingRef, pickTemplate } from "./library";
import { enqueue } from "@/worker/queue";

export type RenderOptions = { aspect: "square" | "portrait"; labeled: boolean };
export const DOOR_STATES = ["closed", "open"] as const;

/** Images per set for a project: public estimates and seller quotes each have their own admin setting. */
export const setModeFor = (source: string | null | undefined, rs: RenderSettings): RenderImages =>
  (source === "web" ? rs.webImages : rs.sellerImages) === "closed" ? "closed" : "pair";

export async function monthSpendUsd() {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ total: sql<string>`COALESCE(SUM(${renderings.costUsd}), 0)` }).from(renderings)
    .where(and(gte(renderings.createdAt, start), ne(renderings.status, "failed")));
  return Number(r?.total ?? 0);
}

/** Sets (batches) with at least one active rendering (not deleted, not failed) count toward the per-project maximum. */
export async function projectPairCount(projectId: number) {
  const [r] = await db.select({ n: sql<number>`COUNT(DISTINCT ${renderings.batchId})` }).from(renderings)
    .where(and(eq(renderings.projectId, projectId), isNull(renderings.deletedAt), ne(renderings.status, "failed")));
  return Number(r?.n ?? 0);
}

/** Quota in sets. A set costs (1 or 2 images) × the per-image estimate. */
export async function renderQuota(projectId: number, rs?: RenderSettings, images = 2) {
  const render = rs ?? (await getSettings()).render;
  const [used, spend] = await Promise.all([projectPairCount(projectId), monthSpendUsd()]);
  const byProject = Math.max(0, render.maxPerProject - used);
  const byBudget = Math.max(0, Math.floor((render.monthlyCapUsd - spend) / Math.max(images * render.costPerImageUsd, 0.0001)));
  return { used, max: render.maxPerProject, spend, cap: render.monthlyCapUsd, remaining: Math.min(byProject, byBudget), budgetLeft: byBudget, images };
}

/** Image ids for the door-closed image, in the order they are sent to the model (photo?, reference, rack product?, cooling?, style?). */
export interface RenderInput { inputPhotoId?: number; templateRefId: number; rackImageKey?: string; coolingRefId?: number; styleRefId?: number }

/** 1-based image positions for the prompt, matching the worker's order. */
export function imagePositions(i: RenderInput): PromptImages {
  let n = 0;
  const photo = i.inputPhotoId ? ++n : undefined;
  const reference = ++n;
  const rack = i.rackImageKey ? ++n : undefined;
  const cooling = i.coolingRefId ? ++n : undefined;
  const style = i.styleRefId ? ++n : undefined;
  return { photo, reference, rack, cooling, style };
}

/**
 * Door-closed inputs: the client's door photo (closed, else open) if any, the cellar type's door-closed reference,
 * the rack product photo, the cooling unit photo on Climate, the style reference. Plus the door-open reference
 * for the open image.
 */
export async function renderInputs(projectId: number, project: { measurements?: Measurements | null; styleRefId?: number | null; selections?: Selections | null }, climate: boolean, rackImageKey?: string) {
  const type = inferCellarType(project.measurements ?? {});
  const shots = await db.select({ id: photos.id, shotType: photos.shotType }).from(photos)
    .where(and(eq(photos.projectId, projectId), inArray(photos.shotType, ["door", "door_open"])));
  const photo = shots.find((p) => p.shotType === "door")?.id ?? shots.find((p) => p.shotType === "door_open")?.id;
  const [closedRef, openRef] = await Promise.all([pickTemplate({ type, doorState: "closed" }), pickTemplate({ type, doorState: "open" })]);
  if (!closedRef || !openRef) return null;
  const cooling = climate ? await pickCoolingRef() : null;
  const closed: RenderInput = {
    ...(photo ? { inputPhotoId: photo } : {}), templateRefId: closedRef.id, ...(rackImageKey ? { rackImageKey } : {}),
    ...(cooling ? { coolingRefId: cooling.id } : {}), ...(project.styleRefId ? { styleRefId: project.styleRefId } : {}),
  };
  return { type, closed, openRefId: openRef.id, fromPhoto: !!photo };
}

/** The door-open row: waits for the closed row, then gets [closed image, open reference]. */
function openRow(o: { projectId: number; batchId: string; closedId: number; openRefId: number; type: ReturnType<typeof inferCellarType>; render: RenderSettings; aspect: string; labeled: boolean; userId: number | null }) {
  return {
    projectId: o.projectId, batchId: o.batchId, status: "queued" as const, model: o.render.model, doorState: "open" as const,
    prompt: buildOpenPrompt({ type: o.type, closed: 1, reference: 2 }),
    params: { ...o.render.params, aspect: o.aspect, templateRefId: o.openRefId, afterRenderingId: o.closedId },
    aspect: o.aspect as "square" | "portrait", labeled: o.labeled, createdBy: o.userId, costUsd: 0,
  };
}

export async function requestRenders(projectId: number, userId: number | null, opts: RenderOptions): Promise<{ ok: true; queued: number } | { ok: false; error: string }> {
  const { render, pricing } = await getSettings();
  const [prow] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!prow) return { ok: false, error: "not_found" };
  const project = normProject(prow);
  const mode = setModeFor(project.source, render);
  const [items, pkg] = await Promise.all([allPriceItems(), getPackage(project.packageId)]);
  // The chosen rack's catalog photo shows the model what the racks look like.
  const rackImageKey = project.selections?.rackId ? items.find((i) => i.id === project.selections!.rackId)?.images?.[0] : undefined;
  const inputs = await renderInputs(projectId, project, !!pkg?.climate, rackImageKey ?? undefined);
  if (!inputs) return { ok: false, error: "no_base_image" };
  const quota = await renderQuota(projectId, render, imagesPerSet(mode));
  if (quota.budgetLeft <= 0) return { ok: false, error: "monthly_cap" };
  if (quota.remaining <= 0) return { ok: false, error: "project_max" };

  const batchId = newId(8);
  const prompt = buildPrompt({
    template: render.promptTemplate, items: new Map(items.map((i) => [i.id, i])), selections: project.selections ?? {}, location: project.location,
    doorState: "closed", climate: !!pkg?.climate, type: inputs.type, images: imagePositions(inputs.closed),
    doorHeightIn: project.measurements?.doorHeightIn, ceilingAboveDoorIn: pricing.ceilingAboveDoorIn,
  });
  const [c] = await db.insert(renderings).values({
    projectId, batchId, status: "queued", prompt, model: render.model, params: { ...render.params, aspect: opts.aspect, ...inputs.closed },
    doorState: "closed", aspect: opts.aspect, labeled: opts.labeled, createdBy: userId, costUsd: 0,
  }).$returningId();
  if (mode === "pair") {
    await db.insert(renderings).values(openRow({ projectId, batchId, closedId: c.id, openRefId: inputs.openRefId, type: inputs.type, render, aspect: opts.aspect, labeled: opts.labeled, userId }));
  }
  await enqueue("render", { renderingId: c.id });
  return { ok: true, queued: imagesPerSet(mode) };
}

const parseParams = (p: unknown) => ((typeof p === "string" ? JSON.parse(p) : p) ?? {}) as Record<string, unknown>;

/** New images for the whole set (same closed prompt and inputs; the open image is remade from the new closed one). Replaces the old set. */
export async function regenerate(renderingId: number, userId: number) {
  const [r] = await db.select().from(renderings).where(eq(renderings.id, renderingId));
  if (!r) return { ok: false as const, error: "not_found" };
  const { render } = await getSettings();
  const set = await db.select().from(renderings).where(and(eq(renderings.projectId, r.projectId), eq(renderings.batchId, r.batchId), isNull(renderings.deletedAt)));
  const closed = set.find((x) => x.doorState === "closed");
  if (!closed) return { ok: false as const, error: "not_found" };
  const open = set.find((x) => x.doorState === "open");
  const quota = await renderQuota(r.projectId, render, open ? 2 : 1);
  if (quota.budgetLeft <= 0) return { ok: false as const, error: "monthly_cap" };
  for (const old of set) await db.update(renderings).set({ deletedAt: new Date(), favorite: false }).where(eq(renderings.id, old.id));
  const batchId = newId(8);
  const [c] = await db.insert(renderings).values({
    projectId: closed.projectId, batchId, status: "queued", prompt: closed.prompt, model: render.model, params: (({ cleanKey: _ck, ...p }) => (void _ck, p))(parseParams(closed.params)),
    doorState: "closed", aspect: closed.aspect, labeled: closed.labeled, createdBy: userId, costUsd: 0,
  }).$returningId();
  if (open) {
    const [prow] = await db.select().from(projects).where(eq(projects.id, r.projectId));
    const type = inferCellarType(prow ? normProject(prow).measurements ?? {} : {});
    const openRefId = Number(parseParams(open.params).templateRefId) || (await pickTemplate({ type, doorState: "open" }))?.id;
    if (openRefId) {
      await db.insert(renderings).values(openRow({ projectId: closed.projectId, batchId, closedId: c.id, openRefId, type, render, aspect: closed.aspect, labeled: closed.labeled, userId }));
    }
  }
  await enqueue("render", { renderingId: c.id });
  return { ok: true as const };
}

/** Open images waiting on a closed image: release them once it is done, fail them if it failed or was deleted. */
async function releaseDependents(closedId: number, outcome: { sourceKey: string } | { error: string }) {
  const rows = await db.select().from(renderings).where(and(eq(renderings.status, "queued"), isNull(renderings.deletedAt), eq(renderings.doorState, "open"),
    sql`JSON_EXTRACT(${renderings.params}, '$.afterRenderingId') = ${closedId}`));
  for (const o of rows) {
    if ("error" in outcome) {
      await db.update(renderings).set({ status: "failed", error: outcome.error }).where(eq(renderings.id, o.id));
    } else {
      await db.update(renderings).set({ params: { ...parseParams(o.params), sourceKey: outcome.sourceKey } }).where(eq(renderings.id, o.id));
      await enqueue("render", { renderingId: o.id }, new Date(), `render:${o.id}`);
    }
  }
}

/** Safety net (worker, every minute): open images whose closed image finished while their release was interrupted (enqueue is deduplicated). */
export async function sweepWaitingRenders() {
  const rows = await db.select().from(renderings).where(and(eq(renderings.status, "queued"), isNull(renderings.deletedAt), eq(renderings.doorState, "open"),
    sql`JSON_EXTRACT(${renderings.params}, '$.afterRenderingId') IS NOT NULL`,
    sql`${renderings.createdAt} < NOW() - INTERVAL 2 MINUTE`));
  for (const o of rows) {
    const [c] = await db.select().from(renderings).where(eq(renderings.id, Number(parseParams(o.params).afterRenderingId)));
    if (!c || c.status === "failed" || c.deletedAt) await releaseDependents(Number(parseParams(o.params).afterRenderingId), { error: "door-closed image failed" });
    else if (c.status === "done" && c.fileKey) await releaseDependents(c.id, { sourceKey: String(parseParams(c.params).cleanKey ?? c.fileKey) });
  }
}

// ---------- Worker side ----------

const REPLICATE = "https://api.replicate.com/v1";
const headers = () => ({ Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`, "Content-Type": "application/json" });

async function dataUri(key: string, max = 1536) {
  const buf = await sharp(await getObject(key)).rotate().resize({ width: max, height: max, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

interface Prediction { id: string; status: string; output?: string[] | string | null; error?: string | null; metrics?: Record<string, number> }

async function createPrediction(model: string, input: Record<string, unknown>): Promise<Prediction> {
  const res = await fetch(`${REPLICATE}/models/${model}/predictions`, {
    method: "POST", headers: { ...headers(), Prefer: "wait=5" }, body: JSON.stringify({ input }), signal: AbortSignal.timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`replicate ${res.status}: ${JSON.stringify(body).slice(0, 500)}`);
  return body as Prediction;
}

async function getPrediction(id: string): Promise<Prediction> {
  const res = await fetch(`${REPLICATE}/predictions/${id}`, { headers: headers(), signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`replicate get ${res.status}`);
  return (await res.json()) as Prediction;
}

/** Small "Concept rendering" tag in the bottom-right corner. */
async function addLabel(img: Buffer, text: string) {
  const meta = await sharp(img).metadata();
  const w = meta.width ?? 1024, h = meta.height ?? 1024;
  const fs = Math.round(w * 0.022);
  const padX = Math.round(fs * 0.8), padY = Math.round(fs * 0.45);
  const tw = Math.round(text.length * fs * 0.56) + padX * 2, th = fs + padY * 2;
  const esc = text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}"><rect width="100%" height="100%" rx="${th / 2}" fill="rgba(20,10,12,0.55)"/><text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fs}" fill="#fff">${esc}</text></svg>`);
  const m = Math.round(w * 0.02);
  return sharp(img).composite([{ input: svg, left: w - tw - m, top: h - th - m }]).jpeg({ quality: 90 }).toBuffer();
}

export async function runRenderJob(renderingId: number, attempt: number, maxAttempts: number) {
  const [r] = await db.select().from(renderings).where(eq(renderings.id, renderingId));
  if (!r || r.deletedAt || r.status === "done") return;
  const { render } = await getSettings();
  const params = (typeof r.params === "string" ? JSON.parse(r.params) : r.params) as Record<string, unknown>;
  try {
    let predictionId = r.predictionId;
    if (!predictionId) {
      // Images in prompt order. Closed: client photo?, cellar reference, rack product?, cooling unit?, style reference?
      // Open: the finished closed image, the door-open reference.
      const ref = async (id: unknown, max = 1536) => {
        const [x] = await db.select({ k: referenceImages.fileKey }).from(referenceImages).where(eq(referenceImages.id, Number(id)));
        if (!x) throw new Error("reference image missing");
        return dataUri(x.k, max);
      };
      const images: string[] = [];
      if (params.afterRenderingId) {
        if (!params.sourceKey) throw new Error("door-closed image not ready");
        images.push(await dataUri(String(params.sourceKey)));
      }
      if (params.inputPhotoId) {
        const [ph] = await db.select({ k: photos.fileKey }).from(photos).where(eq(photos.id, Number(params.inputPhotoId)));
        if (!ph) throw new Error("photo missing");
        images.push(await dataUri(ph.k));
      }
      if (!params.templateRefId) throw new Error("reference image missing");
      images.push(await ref(params.templateRefId));
      if (params.rackImageKey) images.push(await dataUri(String(params.rackImageKey), 1024));
      if (params.coolingRefId) images.push(await ref(params.coolingRefId, 1024));
      if (params.styleRefId) images.push(await ref(params.styleRefId, 1024));
      const { aspect, styleRefId: _s, doorPhotoId: _d, inputPhotoId: _i, templateRefId: _t, coolingRefId: _c, rackImageKey: _r, afterRenderingId: _a, sourceKey: _k, cleanKey: _ck, ...modelParams } = params;
      void _s; void _d; void _i; void _t; void _c; void _r; void _a; void _k; void _ck;
      const input = {
        ...modelParams, prompt: r.prompt, input_images: images, number_of_images: 1,
        aspect_ratio: aspect === "portrait" ? "3:4" : "1:1",
      };
      const p = await createPrediction(r.model, input);
      predictionId = p.id;
      await db.update(renderings).set({ status: "running", predictionId }).where(eq(renderings.id, r.id));
    }
    // Poll up to ~8 minutes.
    let pred: Prediction | null = null;
    for (let i = 0; i < 160; i++) {
      pred = await getPrediction(predictionId);
      if (["succeeded", "failed", "canceled"].includes(pred.status)) break;
      await new Promise((res) => setTimeout(res, 3000));
    }
    if (!pred || pred.status !== "succeeded") throw new Error(`prediction ${pred?.status ?? "timeout"}: ${pred?.error ?? ""}`.slice(0, 500));
    const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
    if (!url) throw new Error("no output");
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`download ${res.status}`);
    let img = Buffer.from(await res.arrayBuffer());
    if (r.aspect === "portrait") {
      // Model offers 3:4; WhatsApp/Instagram portrait is 4:5.
      const meta = await sharp(img).metadata();
      const w = meta.width ?? 1024;
      img = await sharp(img).resize({ width: w, height: Math.round((w * 5) / 4), fit: "cover", position: "centre" }).jpeg({ quality: 92 }).toBuffer();
    }
    // The open image is made from this one: keep an unlabeled copy for it.
    let cleanKey: string | undefined;
    if (r.doorState === "closed" && r.labeled) cleanKey = (await putImage(`renders/${r.projectId}/clean`, img, { max: 2048, quality: 90 })).fileKey;
    if (r.labeled) img = await addLabel(img, render.labelText || "Concept rendering");
    const stored = await putImage(`renders/${r.projectId}`, img, { max: 2048, quality: 90 });
    await db.update(renderings).set({
      status: "done", fileKey: stored.fileKey, thumbKey: stored.thumbKey, costUsd: render.costPerImageUsd, error: null,
      ...(cleanKey ? { params: { ...params, cleanKey } } : {}),
    }).where(eq(renderings.id, r.id));
    if (r.doorState === "closed") await releaseDependents(r.id, { sourceKey: cleanKey ?? stored.fileKey });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const final = attempt >= maxAttempts || /prediction failed|prediction canceled/.test(msg);
    // A failed prediction is final; transport errors retry (resuming the same prediction).
    await db.update(renderings).set(final ? { status: "failed", error: msg.slice(0, 2000) } : { error: msg.slice(0, 2000), ...(/prediction (failed|canceled|timeout)/.test(msg) ? { predictionId: null } : {}) }).where(eq(renderings.id, r.id));
    if (final && r.doorState === "closed") await releaseDependents(r.id, { error: "door-closed image failed" });
    if (!final) throw e;
  }
}
