"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { referenceImages, renderings } from "../db/schema";
import { sessionOrThrow } from "../auth/require";
import { getProject } from "../projects";
import { getCatalogItem, getPackage } from "../catalog";
import { requestRenders, regenerate } from "../renders";
import { getObject, putImage } from "../storage";

async function ownRendering(renderingId: number) {
  const s = await sessionOrThrow();
  const [r] = await db.select().from(renderings).where(eq(renderings.id, renderingId));
  if (!r) throw new Error("not_found");
  const { project } = await getProject(r.projectId, s); // access check (404s for other sellers)
  return { s, r, project };
}

const optsSchema = z.object({
  aspect: z.enum(["square", "portrait"]),
  labeled: z.boolean(),
});

export async function requestRendersAction(projectId: number, opts: z.infer<typeof optsSchema>) {
  const s = await sessionOrThrow();
  await getProject(projectId, s);
  const r = await requestRenders(projectId, s.user.id, optsSchema.parse(opts));
  revalidatePath(`/projects/${projectId}/renders`);
  return r;
}

export async function regenerateAction(renderingId: number) {
  const { s, r } = await ownRendering(renderingId);
  const res = await regenerate(renderingId, s.user.id);
  revalidatePath(`/projects/${r.projectId}/renders`);
  return res;
}

export async function toggleFavoriteAction(renderingId: number) {
  const { r } = await ownRendering(renderingId);
  await db.update(renderings).set({ favorite: !r.favorite }).where(eq(renderings.id, renderingId));
  revalidatePath(`/projects/${r.projectId}/renders`);
}

/** Deletes the whole pair (frees its slot). */
export async function deleteRenderingAction(renderingId: number) {
  const { r } = await ownRendering(renderingId);
  await db.update(renderings).set({ deletedAt: new Date(), favorite: false }).where(and(eq(renderings.projectId, r.projectId), eq(renderings.batchId, r.batchId)));
  revalidatePath(`/projects/${r.projectId}/renders`);
}

/** A favorite rendering joins the reference library only with the client's permission. */
export async function saveToLibraryAction(renderingId: number): Promise<{ ok: boolean; error?: string }> {
  const { r, project } = await ownRendering(renderingId);
  if (!project.libraryConsent) return { ok: false, error: "no_consent" };
  if (r.status !== "done" || !r.fileKey) return { ok: false, error: "not_ready" };
  const [exists] = await db.select({ id: referenceImages.id }).from(referenceImages).where(and(eq(referenceImages.sourceRenderingId, r.id)));
  if (exists) return { ok: true };
  const img = await putImage("library", await getObject(r.fileKey), { max: 2048, quality: 88 });
  const pkg = await getPackage(project.packageId);
  const sel = project.selections ?? {};
  const rack = sel.rackId ? await getCatalogItem(sel.rackId) : null;
  await db.insert(referenceImages).values({
    title: "", fileKey: img.fileKey, thumbKey: img.thumbKey, kind: "concept",
    tags: { location: project.location, woodId: sel.woodSidesId ?? null, packageCode: pkg?.code, rackFinish: rack?.attrs.finish },
    sourceProjectId: project.id, sourceRenderingId: r.id,
  });
  revalidatePath("/library");
  return { ok: true };
}
