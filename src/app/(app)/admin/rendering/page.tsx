import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { getSettings } from "@/server/settings";
import { monthSpendUsd } from "@/server/renders";
import { saveRenderSettingsAction, resetPromptTemplateAction } from "@/server/actions/admin";
import { RenderForm } from "@/components/admin/settings-forms";
import { db } from "@/server/db";
import { clients, projects, renderings } from "@/server/db/schema";
import { dateFmt } from "@/lib/format";
import { FIXED_RULES } from "@/domain/prompt";

export default async function RenderingAdmin() {
  await requireAdmin();
  const [{ render }, spend, t, locale, log] = await Promise.all([
    getSettings(), monthSpendUsd(), getTranslations("admin.rendering"), getLocale(),
    db.select({ r: renderings, client: clients.name }).from(renderings)
      .innerJoin(projects, eq(projects.id, renderings.projectId)).innerJoin(clients, eq(clients.id, projects.clientId))
      .orderBy(desc(renderings.id)).limit(50),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div>
        <h1 className="h1 mb-4">{t("title")}</h1>
        <RenderForm key={JSON.stringify(render).length} r={render} action={saveRenderSettingsAction} />
        <form action={resetPromptTemplateAction} className="mt-2"><button className="text-xs text-muted underline">{t("resetTemplate")}</button></form>
        <div className="card mt-4 p-5 text-sm">
          <p className="mb-2 font-semibold">{t("fixedRules")}</p>
          <ul className="list-disc space-y-1 pl-5 text-muted">{FIXED_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
        </div>
      </div>
      <aside className="space-y-4">
        <div className="card p-4">
          <p className="text-sm text-muted">{t("thisMonth")}</p>
          <p className="font-serif text-3xl font-semibold text-wine-700">${spend.toFixed(2)} <span className="text-base text-muted">/ ${render.monthlyCapUsd}</span></p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream"><div className="h-full bg-wine-600" style={{ width: `${Math.min(100, (spend / Math.max(render.monthlyCapUsd, 0.01)) * 100)}%` }} /></div>
        </div>
        <div className="card p-4 text-sm">
          <p className="mb-2 font-semibold">{t("log")}</p>
          <ul className="space-y-1.5">
            {log.map(({ r, client }) => (
              <li key={r.id} className="flex justify-between gap-2">
                <Link href={`/projects/${r.projectId}/renders`} className="truncate hover:underline">{client}</Link>
                <span className="shrink-0 text-xs text-muted">{t(`status.${r.status}`)} · ${Number(r.costUsd).toFixed(2)} · {dateFmt(r.createdAt, locale)}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
