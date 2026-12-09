import { asc } from "drizzle-orm";
import { getLocale, getTranslations } from "next-intl/server";
import { requireAdmin } from "@/server/auth/require";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { UsersAdmin } from "@/components/admin/users-admin";
import { dateFmt } from "@/lib/format";

export default async function UsersPage() {
  const s = await requireAdmin();
  const [rows, t, locale] = await Promise.all([db.select().from(users).orderBy(asc(users.name)), getTranslations("admin.users"), getLocale()]);
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{t("title")}</h1>
      <UsersAdmin meId={s.user.id} users={rows.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, hasPassword: !!u.passwordHash, lastLogin: u.lastLoginAt ? dateFmt(u.lastLoginAt, locale) : null }))} />
    </div>
  );
}
