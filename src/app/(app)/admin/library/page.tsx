import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { listLibrary } from "@/server/library";
import { listCatalog, listPackages } from "@/server/catalog";
import { fileUrl } from "@/server/storage";
import { LOCATIONS } from "@/server/db/schema";
import { LibraryAdmin } from "@/components/admin/library-admin";

export default async function LibraryAdminPage() {
  await requireAdmin();
  const [rows, woods, pkgs, t, tl] = await Promise.all([listLibrary(false), listCatalog({ type: "wood" }), listPackages(), getTranslations("admin.library"), getTranslations("location")]);
  return (
    <div>
      <h1 className="h1 mb-1">{t("title")}</h1>
      <p className="mb-4 text-sm text-muted">{t("help")}</p>
      <LibraryAdmin
        items={rows.map((r) => ({ id: r.id, thumb: fileUrl(r.thumbKey), title: r.title, kind: r.kind, active: r.active, ...r.tags, fromProject: !!r.sourceProjectId }))}
        locations={LOCATIONS.map((l) => ({ v: l, l: tl(l) }))} woods={woods.map((w) => ({ v: String(w.id), l: w.name }))} packages={pkgs.map((p) => ({ v: p.code, l: p.name }))} />
    </div>
  );
}
