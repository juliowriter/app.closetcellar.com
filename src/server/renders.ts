/**
 * Renderings, always in pairs (door closed + door open): the cellar type's reference photo (+ the client's door photo,
 * the cooling unit photo on Climate, a style reference) + chosen options → Replicate image model.
 * Requests are queued as `render` jobs; the worker calls Replicate, stores the image, logs cost.
 */
import { and, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import sharp from "sharp";
import { db } from "./db";
import { photos, projects, referenceImages, renderings } from "./db/schema";
import { getObject, putImage } from "./storage";
import { getSettings, type RenderSettings } from "./settings";
import { allPriceItems, getPackage } from "./catalog";
import { normProject } from "./projects";
import { newId } from "./ids";
import { buildPrompt, type PromptImages } from "@/domain/prompt";
import { inferCellarType } from "@/domain/pricing";
import type { Measurements, Selections } from "@/domain/types";
import { pickCoolingRef, pickTemplate } from "./library";
import { enqueue } from "@/worker/queue";

/** Every request makes a pair: one image with the door closed and one with it open. */
export type RenderOptions = { aspect: "square" | "portrait"; labeled: boolean };
export const DOOR_STATES = ["closed", "open"] as const;

export async function monthSpendUsd() {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ total: sql<string>`COALESCE(SUM(${renderings.costUsd}), 0)` }).from(renderings)
    .where(and(gte(renderings.createdAt, start), ne(renderings.status, "failed")));
  return Number(r?.total ?? 0);
}

/** Pairs (batches) with at least one active rendering (not deleted, not failed) count toward the per-project maximum. */
export async function projectPairCount(projectId: number) {
  const [r] = await db.select({ n: sql<number>`COUNT(DISTINCT ${renderings.batchId})` }).from(renderings)
    .where(and(eq(renderings.projectId, projectId), isNull(renderings.deletedAt), ne(renderings.status, "failed")));
  return Number(r?.n ?? 0);
}

/** Quota in pairs. A pair costs 2 × the per-image estimate. */
export async function renderQuota(projectId: number, rs?: RenderSettings) {
  const render = rs ?? (await getSettings()).render;
  const [used, spend] = await Promise.all([projectPairCount(projectId), monthSpendUsd()]);
  const byProject = Math.max(0, render.maxPerProject - used);
  const byBudget = Math.max(0, Math.floor((render.monthlyCapUsd - spend) / Math.max(2 * render.costPerImageUsd, 0.0001)));
  return { used, max: render.maxPerProject, spend, cap: render.monthlyCapUsd, remaining: Math.min(byProject, byBudget), budgetLeft: byBudget };
}

/** Image ids per door state, in the order they are sent to the model (photo?, reference, rack product?, cooling?, style?). */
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
 * Inputs per door state: the client's matching door photo (or the other one) if any, always the
 * cellar type's reference photo for that state, the cooling unit photo on Climate, and the style reference.
 */
export async function renderInputs(projectId: number, project: { measurements?: Measurements | null; styleRefId?: number | null; selections?: Selections | null }, climate: boolean, rackImageKey?: string) {
  const type = inferCellarType(project.measurements ?? {});
  const shots = await db.select({ id: photos.id, shotType: photos.shotType }).from(photos)
    .where(and(eq(photos.projectId, projectId), inArray(photos.shotType, ["door", "door_open"])));
  const closed = shots.find((p) => p.shotType === "door")?.id, open = shots.find((p) => p.shotType === "door_open")?.id;
  const cooling = climate ? await pickCoolingRef() : null;
  const out: Partial<Record<(typeof DOOR_STATES)[number], RenderInput>> = {};
  for (const state of DOOR_STATES) {
    const ref = await pickTemplate({ type, doorState: state });
    if (!ref) return null;
    const photo = state === "closed" ? closed ?? open : open ?? closed;
    out[state] = {
      ...(photo ? { inputPhotoId: photo } : {}), templateRefId: ref.id, ...(rackImageKey ? { rackImageKey } : {}),
      ...(cooling ? { coolingRefId: cooling.id } : {}), ...(project.styleRefId ? { styleRefId: project.styleRefId } : {}),
    };
  }
  return { type, closed: out.closed!, open: out.open!, fromPhoto: !!(closed || open) };
}

export async function requestRenders(projectId: number, userId: number | null, opts: RenderOptions): Promise<{ ok: true; queued: number } | { ok: false; error: string }> {
  const { render } = await getSettings();
  const [prow] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!prow) return { ok: false, error: "not_found" };
  const project = normProject(prow);
  const [items, pkg] = await Promise.all([allPriceItems(), getPackage(project.packageId)]);
  // The chosen rack's catalog photo shows the model what the racks look like.
  const rackImageKey = project.selections?.rackId ? items.find((i) => i.id === project.selections!.rackId)?.images?.[0] : undefined;
  const inputs = await renderInputs(projectId, project, !!pkg?.climate, rackImageKey ?? undefined);
  if (!inputs) return { ok: false, error: "no_base_image" };
  const quota = await renderQuota(projectId, render);
  if (quota.budgetLeft <= 0) return { ok: false, error: "monthly_cap" };
  if (quota.remaining <= 0) return { ok: false, error: "project_max" };

  const itemMap = new Map(items.map((i) => [i.id, i]));
  const batchId = newId(8);
  for (const doorState of DOOR_STATES) {
    const input = inputs[doorState];
    const prompt = buildPrompt({
      template: render.promptTemplate, items: itemMap, selections: project.selections ?? {}, location: project.location,
      doorState, climate: !!pkg?.climate, type: inputs.type, images: imagePositions(input),
    });
    const params = { ...render.params, aspect: opts.aspect, ...input };
    const [r] = await db.insert(renderings).values({
      projectId, batchId, status: "queued", prompt, model: render.model, params, doorState, aspect: opts.aspect,
      labeled: opts.labeled, createdBy: userId, costUsd: 0,
    }).$returningId();
    await enqueue("render", { renderingId: r.id });
  }
  return { ok: true, queued: 2 };
}

/** New images for the whole pair (same prompts and inputs). Replaces the old pair, so it doesn't use another slot. */
export async function regenerate(renderingId: number, userId: number) {
  const [r] = await db.select().from(renderings).where(eq(renderings.id, renderingId));
  if (!r) return { ok: false as const, error: "not_found" };
  const { render } = await getSettings();
  const quota = await renderQuota(r.projectId, render);
  if (quota.budgetLeft <= 0) return { ok: false as const, error: "monthly_cap" };
  const pair = await db.select().from(renderings).where(and(eq(renderings.projectId, r.projectId), eq(renderings.batchId, r.batchId), isNull(renderings.deletedAt)));
  const batchId = newId(8);
  for (const old of pair) {
    await db.update(renderings).set({ deletedAt: new Date(), favorite: false }).where(eq(renderings.id, old.id));
    const params = typeof old.params === "string" ? JSON.parse(old.params) : old.params;
    const [n] = await db.insert(renderings).values({
      projectId: old.projectId, batchId, status: "queued", prompt: old.prompt, model: render.model, params,
      doorState: old.doorState, aspect: old.aspect, labeled: old.labeled, createdBy: userId, costUsd: 0,
    }).$returningId();
    await enqueue("render", { renderingId: n.id });
  }
  return { ok: true as const };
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
      // Images in prompt order: client photo?, cellar reference, cooling unit?, style reference?
      const ref = async (id: unknown, max = 1536) => {
        const [x] = await db.select({ k: referenceImages.fileKey }).from(referenceImages).where(eq(referenceImages.id, Number(id)));
        if (!x) throw new Error("reference image missing");
        return dataUri(x.k, max);
      };
      const images: string[] = [];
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
      const { aspect, styleRefId: _s, doorPhotoId: _d, inputPhotoId: _i, templateRefId: _t, coolingRefId: _c, rackImageKey: _r, ...modelParams } = params;
      void _s; void _d; void _i; void _t; void _c; void _r;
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
    if (r.labeled) img = await addLabel(img, render.labelText || "Concept rendering");
    const stored = await putImage(`renders/${r.projectId}`, img, { max: 2048, quality: 90 });
    await db.update(renderings).set({ status: "done", fileKey: stored.fileKey, thumbKey: stored.thumbKey, costUsd: render.costPerImageUsd, error: null }).where(eq(renderings.id, r.id));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const final = attempt >= maxAttempts || /prediction failed|prediction canceled/.test(msg);
    // A failed prediction is final; transport errors retry (resuming the same prediction).
    await db.update(renderings).set(final ? { status: "failed", error: msg.slice(0, 2000) } : { error: msg.slice(0, 2000), ...(/prediction (failed|canceled|timeout)/.test(msg) ? { predictionId: null } : {}) }).where(eq(renderings.id, r.id));
    if (!final) throw e;
  }
}
