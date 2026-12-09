"use client";

import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Submit } from "@/components/ui/submit";
import { inviteUserAction, resendInviteAction, updateUserAction } from "@/server/actions/admin";
import { LOCALES, LOCALE_NAMES } from "@/i18n/locales";

interface U { id: number; name: string; email: string; role: "admin" | "seller"; active: boolean; hasPassword: boolean; lastLogin: string | null }

export function UsersAdmin({ users, meId }: { users: U[]; meId: number }) {
  const t = useTranslations("admin.users");
  const router = useRouter();
  const [state, action] = useActionState(inviteUserAction, undefined);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<unknown>) => start(async () => { await fn(); router.refresh(); });
  return (
    <div className="space-y-4">
      <ul className="card divide-y divide-line">
        {users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className={u.active ? "font-medium" : "font-medium text-muted line-through"}>{u.name}</p>
              <p className="text-xs text-muted">{u.email} · {u.hasPassword ? (u.lastLogin ? t("lastLogin", { d: u.lastLogin }) : t("neverLoggedIn")) : t("invited")}</p>
            </div>
            {u.id === meId ? <span className="chip">{t(`role.${u.role}`)} · {t("you")}</span> : (
              <div className="flex flex-wrap gap-1.5">
                <select key={String(u.role)} defaultValue={u.role} disabled={pending} onChange={(e) => run(() => updateUserAction(u.id, { role: e.target.value as "admin" | "seller" }))} className="input w-auto py-1.5 text-sm">
                  <option value="seller">{t("role.seller")}</option><option value="admin">{t("role.admin")}</option>
                </select>
                {!u.hasPassword && <button type="button" disabled={pending} onClick={() => run(() => resendInviteAction(u.id))} className="btn-ghost py-1.5 text-xs">{t("resend")}</button>}
                <button type="button" disabled={pending} onClick={() => run(() => updateUserAction(u.id, { active: !u.active }))} className={u.active ? "btn-danger py-1.5 text-xs" : "btn-ghost py-1.5 text-xs"}>{u.active ? t("deactivate") : t("activate")}</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <form action={action} className="card grid gap-3 p-5 sm:grid-cols-2">
        <p className="font-semibold sm:col-span-2">{t("invite")}</p>
        <div><label className="label" htmlFor="name">{t("name")}</label><input id="name" name="name" required className="input" /></div>
        <div><label className="label" htmlFor="email">{t("email")}</label><input id="email" name="email" type="email" required className="input" /></div>
        <div><label className="label" htmlFor="role">{t("roleLabel")}</label><select id="role" name="role" className="input"><option value="seller">{t("role.seller")}</option><option value="admin">{t("role.admin")}</option></select></div>
        <div><label className="label" htmlFor="locale">{t("language")}</label><select id="locale" name="locale" className="input">{LOCALES.map((l) => <option key={l} value={l}>{LOCALE_NAMES[l]}</option>)}</select></div>
        {state?.error && <p className="text-sm text-red-700 sm:col-span-2">{t(`errors.${state.error}`)}</p>}
        {state?.ok && <p className="text-sm text-emerald-700 sm:col-span-2">{t("invitedOk")}</p>}
        <div className="sm:col-span-2"><Submit>{t("sendInvite")}</Submit></div>
      </form>
    </div>
  );
}
