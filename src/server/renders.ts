/**
 * Renderings: the client's straight-on door photo + chosen options → Replicate image model.
 * Requests are queued as `render` jobs; the worker calls Replicate, stores the image, logs cost.
 */
import { and, eq, gte, isNull, ne, sql } from "drizzle-orm";
import sharp from "sharp";
import { db } from "./db";
import { photos, projects, referenceImages, renderings } from "./db/schema";
import { getObject, putImage } from "./storage";
import { getSettings, type RenderSettings } from "./settings";
import { allPriceItems, getPackage } from "./catalog";
import { normProject } from "./projects";
import { newId } from "./ids";
import { buildPrompt } from "@/domain/prompt";
import { enqueue } from "@/worker/queue";

export type RenderOptions = { count: number; doorState: "open" | "closed"; aspect: "square" | "portrait"; labeled: boolean };

export async function monthSpendUsd() {
  const start = new Date(); start.setUTCDate(1); start.setUTCHours(0, 0, 0, 0);
  const [r] = await db.select({ total: sql<string>`COALESCE(SUM(${renderings.costUsd}), 0)` }).from(renderings)
    .where(and(gte(renderings.createdAt, start), ne(renderings.status, "failed")));
  return Number(r?.total ?? 0);
}

/** Active renderings (not deleted, not failed) count toward the per-project maximum. */
export async function projectRenderCount(projectId: number) {
  const [r] = await db.select({ n: sql<number>`COUNT(*)` }).from(renderings)
    .where(and(eq(renderings.projectId, projectId), isNull(renderings.deletedAt), ne(renderings.status, "failed")));
  return Number(r?.n ?? 0);
}

export async function renderQuota(projectId: number, rs?: RenderSettings) {
  const render = rs ?? (await getSettings()).render;
  const [used, spend] = await Promise.all([projectRenderCount(projectId), monthSpendUsd()]);
  const byProject = Math.max(0, render.maxPerProject - used);
  const byBudget = Math.max(0, Math.floor((render.monthlyCapUsd - spend) / Math.max(render.costPerImageUsd, 0.0001)));
  return { used, max: render.maxPerProject, spend, cap: render.monthlyCapUsd, remaining: Math.min(byProject, byBudget), budgetLeft: byBudget };
}

export async function requestRenders(projectId: number, userId: number, opts: RenderOptions): Promise<{ ok: true; queued: number } | { ok: false; error: string }> {
  const { render } = await getSettings();
  const [prow] = await db.select().from(projects).where(eq(projects.id, projectId));
  if (!prow) return { ok: false, error: "not_found" };
  const project = normProject(prow);
  const [door] = await db.select().from(photos).where(and(eq(photos.projectId, projectId), eq(photos.shotType, "door"))).limit(1);
  if (!door) return { ok: false, error: "no_door_photo" };
  const quota = await renderQuota(projectId, render);
  if (quota.budgetLeft <= 0) return { ok: false, error: "monthly_cap" };
  if (quota.remaining <= 0) return { ok: false, error: "project_max" };
  const count = Math.max(1, Math.min(5, Math.floor(opts.count), quota.remaining));

  const [items, pkg] = await Promise.all([allPriceItems(), getPackage(project.packageId)]);
  const prompt = buildPrompt({
    template: render.promptTemplate, items: new Map(items.map((i) => [i.id, i])), selections: project.selections ?? {},
    location: project.location, doorState: opts.doorState, climate: !!pkg?.climate, hasStyleReference: !!project.styleRefId,
  });
  const batchId = newId(8);
  const params = { ...render.params, aspect: opts.aspect, styleRefId: project.styleRefId ?? null, doorPhotoId: door.id };
  for (let i = 0; i < count; i++) {
    const [r] = await db.insert(renderings).values({
      projectId, batchId, status: "queued", prompt, model: render.model, params, doorState: opts.doorState, aspect: opts.aspect,
      labeled: opts.labeled, createdBy: userId, costUsd: 0,
    }).$returningId();
    await enqueue("render", { renderingId: r.id });
  }
  return { ok: true, queued: count };
}

/** Same prompt and settings, new image. */
export async function regenerate(renderingId: number, userId: number) {
  const [r] = await db.select().from(renderings).where(eq(renderings.id, renderingId));
  if (!r) return { ok: false as const, error: "not_found" };
  const { render } = await getSettings();
  const quota = await renderQuota(r.projectId, render);
  if (quota.budgetLeft <= 0) return { ok: false as const, error: "monthly_cap" };
  // Regenerate replaces the old image, so it doesn't use another slot.
  await db.update(renderings).set({ deletedAt: new Date() }).where(eq(renderings.id, renderingId));
  const params = typeof r.params === "string" ? JSON.parse(r.params) : r.params;
  const [n] = await db.insert(renderings).values({
    projectId: r.projectId, batchId: r.batchId, status: "queued", prompt: r.prompt, model: render.model, params,
    doorState: r.doorState, aspect: r.aspect, labeled: r.labeled, createdBy: userId, costUsd: 0,
  }).$returningId();
  await enqueue("render", { renderingId: n.id });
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
      const [door] = await db.select().from(photos).where(eq(photos.id, Number(params.doorPhotoId)));
      if (!door) throw new Error("door photo missing");
      const images = [await dataUri(door.fileKey)];
      if (params.styleRefId) {
        const [ref] = await db.select().from(referenceImages).where(eq(referenceImages.id, Number(params.styleRefId)));
        if (ref) images.push(await dataUri(ref.fileKey, 1024));
      }
      const { aspect, styleRefId: _s, doorPhotoId: _d, ...modelParams } = params;
      void _s; void _d;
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
