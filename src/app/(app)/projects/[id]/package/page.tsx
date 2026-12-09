import { getLocale, getTranslations } from "next-intl/server";
import { Check, Snowflake } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { getProject, listPackages } from "@/server/projects";
import { choosePackageAction } from "@/server/actions/projects";
import { Submit } from "@/components/ui/submit";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export default async function PackageStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project } = await getProject(id, s);
  const [pkgs, t, locale] = await Promise.all([listPackages(true), getTranslations("package"), getLocale()]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t("intro")}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {pkgs.map((p) => {
          const copy = p.copy[locale] ?? p.copy.en ?? { summary: "", includes: [] };
          const on = project.packageId === p.id;
          return (
            <form key={p.id} action={choosePackageAction.bind(null, id, p.id)} className={cn("card flex flex-col p-5", on && "border-wine-600 ring-2 ring-wine-100")}>
              <div className="mb-1 flex items-center justify-between">
                <h2 className="h2">{p.name}</h2>
                {p.climate && <Snowflake className="size-5 text-sky-600" />}
              </div>
              <p className="mb-3 text-sm text-muted">{copy.summary}</p>
              <ul className="mb-4 flex-1 space-y-1.5 text-sm">
                {copy.includes.map((x, i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-gold-500" />{x}</li>)}
              </ul>
              <p className="mb-3 text-xs text-muted">{t("from", { price: money(Number(p.minPrice), locale) })}</p>
              <Submit variant={on ? "primary" : "ghost"} className="w-full">{on ? t("selected") : t("choose")}</Submit>
            </form>
          );
        })}
      </div>
      {project.packageId && <p className="text-xs text-muted">{t("resetNote")}</p>}
    </div>
  );
}
