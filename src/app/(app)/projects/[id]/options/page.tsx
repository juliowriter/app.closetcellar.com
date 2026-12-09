import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject, liveQuote } from "@/server/projects";
import { listCatalog } from "@/server/catalog";
import { fileUrl } from "@/server/storage";
import { publicAttrs } from "@/domain/types";
import { OptionsEditor, type OptionItem } from "@/components/project/options-editor";

export default async function OptionsStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  const [rows, { result, pkg }, t] = await Promise.all([listCatalog(), liveQuote(project, { admin: s.isAdmin }), getTranslations("options")]);
  const sel = project.selections ?? {};
  const chosen = new Set([sel.woodSidesId, sel.woodBackId, sel.woodCeilingId, sel.rackId, sel.doorId, sel.displayId, sel.lightingId, sel.coolingId, ...(sel.addons ?? []).map((a) => a.id)]);
  // Active items, plus inactive ones this project already uses (so they stay visible).
  const items: OptionItem[] = rows.filter((r) => r.active || chosen.has(r.id)).map((r) => ({
    id: r.id, type: r.type, name: r.name, price: Number(r.price), attrs: publicAttrs(r.attrs), thumb: r.images[0] ? fileUrl(r.images[0]) : null, placeholder: r.placeholder,
  }));
  return (
    <div className="space-y-6">
      {!pkg && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{t("noPackage")} <Link href={`/projects/${id}/package`} className="underline">{t("choosePackage")}</Link></p>}
      <OptionsEditor projectId={id} items={items} initial={sel} climate={!!pkg?.climate} initialQuote={result} />
      <div className="flex justify-end"><Link href={`/projects/${id}/quote`} className="btn-primary">{t("next")}</Link></div>
    </div>
  );
}
