import { getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { listStyleLibrary } from "@/server/library";
import { listCatalog, listPackages } from "@/server/catalog";
import { getProject } from "@/server/projects";
import { fileUrl } from "@/server/storage";
import { LibraryGrid, type LibItem } from "@/components/app/library-grid";

export const metadata = { title: "Library" };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const s = await requireSession();
  const pid = Number((await searchParams).project) || null;
  const [rows, woods, pkgs, t] = await Promise.all([listStyleLibrary(), listCatalog({ type: "wood" }), listPackages(), getTranslations("library")]);
  const proj = pid ? await getProject(pid, s) : null;
  const items: LibItem[] = rows.map((r) => ({
    id: r.id, url: fileUrl(r.fileKey), thumb: fileUrl(r.thumbKey), kind: r.kind, title: r.title,
    location: r.tags.location, woodId: r.tags.woodId, woodName: woods.find((w) => w.id === r.tags.woodId)?.name, rackFinish: r.tags.rackFinish, packageCode: r.tags.packageCode,
  }));
  return (
    <div>
      <h1 className="h1 mb-1">{t("title")}</h1>
      <p className="mb-4 text-sm text-muted">{t("help")}</p>
      <LibraryGrid items={items} packages={pkgs.map((p) => ({ code: p.code, name: p.name }))}
        project={proj ? { id: proj.project.id, name: proj.client.name, styleRefId: proj.project.styleRefId } : null} />
    </div>
  );
}
