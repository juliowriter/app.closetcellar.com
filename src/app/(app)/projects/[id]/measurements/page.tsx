import { getLocale, getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject } from "@/server/projects";
import { saveMeasurementsAction } from "@/server/actions/projects";
import { MeasureForm } from "@/components/project/measure-form";
import { closetAreas, closetVolumeCuFt } from "@/domain/pricing";
import { num } from "@/lib/format";
import { getSettings } from "@/server/settings";
import { cellarTypeThumbs } from "@/server/library";

export default async function MeasureStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  const [t, locale, { pricing }, thumbs] = await Promise.all([getTranslations("measure"), getLocale(), getSettings(), cellarTypeThumbs()]);
  const m = project.measurements ?? {};
  const a = closetAreas(m);
  const has = !!(m.widthIn && m.depthIn && m.heightIn);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <MeasureForm action={saveMeasurementsAction.bind(null, id)} m={m} underStairs={project.location === "under_stairs"} types={pricing.cellarTypes} thumbs={thumbs} above={pricing.ceilingAboveDoorIn} />
      {has && (
        <div className="card grid grid-cols-3 gap-3 p-4 text-center text-sm">
          <div><p className="text-muted">{t("cladArea")}</p><p className="font-semibold">{num(a.cladSqft, locale)} sq ft</p></div>
          <div><p className="text-muted">{t("floorArea")}</p><p className="font-semibold">{num(a.floorSqft, locale)} sq ft</p></div>
          <div><p className="text-muted">{t("volume")}</p><p className="font-semibold">{num(closetVolumeCuFt(m), locale)} cu ft</p></div>
        </div>
      )}
    </div>
  );
}
