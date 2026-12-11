import Link from "next/link";
import { eq, inArray } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject, projectPhotos, projectRenderings } from "@/server/projects";
import { renderQuota, setModeFor } from "@/server/renders";
import { getSettings, imagesPerSet } from "@/server/settings";
import { fileUrl } from "@/server/storage";
import { db } from "@/server/db";
import { referenceImages } from "@/server/db/schema";
import { RendersPanel, type RenderView } from "@/components/project/renders-panel";

export default async function RendersStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  const { render } = await getSettings();
  const mode = setModeFor(project.source, render);
  const [photos, renders, quota, t] = await Promise.all([projectPhotos(id), projectRenderings(id), renderQuota(id, render, imagesPerSet(mode)), getTranslations("renders")]);
  const closed = photos.find((p) => p.shotType === "door"), open = photos.find((p) => p.shotType === "door_open");
  const [ref] = project.styleRefId ? await db.select().from(referenceImages).where(eq(referenceImages.id, project.styleRefId)) : [];
  const ids = renders.map((r) => r.id);
  const inLib = ids.length ? await db.select({ id: referenceImages.sourceRenderingId }).from(referenceImages).where(inArray(referenceImages.sourceRenderingId, ids)) : [];
  const views: RenderView[] = renders.map((r) => ({
    id: r.id, batchId: r.batchId, status: r.status, url: fileUrl(r.fileKey), thumb: fileUrl(r.thumbKey ?? r.fileKey), favorite: r.favorite,
    doorState: r.doorState, aspect: r.aspect, error: r.error, inLibrary: inLib.some((x) => x.id === r.id),
  }));
  return (
    <div className="space-y-4">
      <RendersPanel projectId={id} renders={views} quota={quota}
        closedUrl={closed ? fileUrl(closed.thumbKey) : null} openUrl={open ? fileUrl(open.thumbKey) : null}
        styleRef={ref ? { id: ref.id, thumb: fileUrl(ref.thumbKey) } : null} consent={project.libraryConsent} pairMode={mode === "pair"} />
      <p className="text-xs text-muted">{t("favoritesNote")}</p>
      <div className="flex justify-end"><Link href={`/projects/${id}/send`} className="btn-primary">{t("next")}</Link></div>
    </div>
  );
}
