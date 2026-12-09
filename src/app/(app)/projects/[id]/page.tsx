import { redirect } from "next/navigation";
import { requireSession } from "@/server/auth/require";
import { getProject, projectPhotos } from "@/server/projects";

/** Open the project at the first step that still needs work. */
export default async function ProjectIndex({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  if (project.status !== "draft") redirect(`/projects/${id}/send`);
  const photos = await projectPhotos(id);
  const m = project.measurements ?? {};
  if (!photos.some((p) => p.shotType === "door")) redirect(`/projects/${id}/photos`);
  if (!(m.widthIn && m.depthIn && m.heightIn)) redirect(`/projects/${id}/measurements`);
  if (!project.packageId) redirect(`/projects/${id}/package`);
  redirect(`/projects/${id}/options`);
}
