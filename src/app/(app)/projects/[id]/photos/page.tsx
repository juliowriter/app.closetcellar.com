import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject, projectPhotos } from "@/server/projects";
import { fileUrl } from "@/server/storage";
import { PhotoUploader, type PhotoView } from "@/components/project/photo-uploader";

export default async function PhotosStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  await getProject(id, s);
  const [photos, t] = await Promise.all([projectPhotos(id), getTranslations("photos")]);
  const views: PhotoView[] = photos.map((p) => ({ id: p.id, shotType: p.shotType, url: fileUrl(p.fileKey), thumb: fileUrl(p.thumbKey) }));
  const hasDoor = photos.some((p) => p.shotType === "door");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <p className="text-sm text-muted">{t("intro")}</p>
      <PhotoUploader projectId={id} photos={views} />
      <div className="flex justify-end">
        <Link href={`/projects/${id}/measurements`} className={hasDoor ? "btn-primary" : "btn-ghost"}>{t("next")}</Link>
      </div>
    </div>
  );
}
