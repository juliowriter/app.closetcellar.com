import Link from "next/link";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { db } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { parseJson } from "@/lib/json";
import { dateFmt, money } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const s = await requireSession();
  const [rows, t, locale] = await Promise.all([
    db.select().from(notifications).where(eq(notifications.userId, s.user.id)).orderBy(desc(notifications.id)).limit(100),
    getTranslations("notifications"), getLocale(),
  ]);
  // Opening the page marks everything read (after rendering the unread markers once).
  await db.update(notifications).set({ readAt: new Date() }).where(and(eq(notifications.userId, s.user.id), isNull(notifications.readAt)));
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("title")}</h1>
      {rows.length === 0 ? <p className="card p-8 text-center text-muted">{t("empty")}</p> : (
        <ul className="card divide-y divide-line">
          {rows.map((n) => {
            const d = parseJson<Record<string, string | number>>(n.data, {});
            return (
              <li key={n.id}>
                <Link href={n.projectId ? `/projects/${n.projectId}/send` : "#"} className={cn("flex gap-3 p-4 hover:bg-cream/60", !n.readAt && "bg-wine-50/50")}>
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-wine-600")} />
                  <div className="flex-1 text-sm">
                    <p>{t(n.type, { client: String(d.client ?? ""), name: String(d.name ?? ""), kind: String(d.kind ?? ""), total: money(Number(d.to ?? d.total ?? 0), locale), v: String(d.version ?? "") })}</p>
                    <p className="text-xs text-muted">{dateFmt(n.createdAt, locale)}</p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
