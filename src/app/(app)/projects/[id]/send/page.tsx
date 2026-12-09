import { desc, eq } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject, liveQuote } from "@/server/projects";
import { latestQuote } from "@/server/quotes";
import { quoteUrl } from "@/server/quote-email";
import { db } from "@/server/db";
import { quoteEvents } from "@/server/db/schema";
import { SendPanel } from "@/components/project/send-panel";
import { WHATSAPP_COPY } from "@/i18n/quote-copy";
import { money, waNumber, dateFmt } from "@/lib/format";
import { parseJson } from "@/lib/json";

export default async function SendStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project, client } = await getProject(id, s);
  const [{ result }, last, events, t, locale] = await Promise.all([
    liveQuote(project, { admin: false }), latestQuote(id),
    db.select().from(quoteEvents).where(eq(quoteEvents.projectId, id)).orderBy(desc(quoteEvents.id)).limit(30),
    getTranslations("send"), getLocale(),
  ]);
  const url = quoteUrl(project);
  const upToDate = !!last && Number(last.total) === result.total &&
    JSON.stringify(last.snapshot.selections) === JSON.stringify(project.selections ?? {}) &&
    JSON.stringify(last.snapshot.measurements) === JSON.stringify(project.measurements ?? {});
  const wa = waNumber(client.phone);
  const lang = client.language;
  const waUrl = wa && last ? `https://wa.me/${wa}?text=${encodeURIComponent(WHATSAPP_COPY[lang](client.name.split(" ")[0], url, money(Number(last.total), lang)))}` : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <SendPanel projectId={id} url={url} waUrl={waUrl} hasEmail={!!client.email} status={project.status}
        locked={last ? { version: last.version, total: money(Number(last.total), locale) } : null}
        liveTotal={money(result.total, locale)} upToDate={upToDate} />
      <aside className="card p-4 text-sm">
        <p className="mb-2 font-semibold">{t("activity")}</p>
        {events.length === 0 ? <p className="text-muted">{t("noActivity")}</p> : (
          <ul className="space-y-2">
            {events.map((e) => {
              const d = parseJson<Record<string, unknown>>(e.data, {});
              return (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>{t(`event.${e.type}`, { v: String(d.version ?? ""), name: String(d.name ?? ""), channel: String(d.channel ?? ""), status: String(d.status ?? "") })}</span>
                  <span className="shrink-0 text-xs text-muted">{dateFmt(e.createdAt, locale)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}
