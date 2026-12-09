"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { FolderOpen, Images, Settings2, UserRound, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function BottomNav({ isAdmin }: { isAdmin: boolean }) {
  const t = useTranslations("nav");
  const path = usePathname();
  const items = [
    { href: "/projects", label: t("projects"), icon: FolderOpen },
    { href: "/library", label: t("library"), icon: Images },
    { href: "/projects/new", label: t("new"), icon: Plus, primary: true },
    ...(isAdmin ? [{ href: "/admin", label: t("admin"), icon: Settings2 }] : []),
    { href: "/account", label: t("account"), icon: UserRound },
  ];
  return (
    <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto flex max-w-lg items-stretch justify-around">
        {items.map((it) => {
          const active = it.href === "/projects" ? path === "/projects" || (path.startsWith("/projects/") && path !== "/projects/new") : path.startsWith(it.href);
          return (
            <li key={it.href} className="flex-1">
              <Link href={it.href} className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-wine-600" : "text-muted")}>
                {it.primary ? <span className="-mt-5 grid size-11 place-items-center rounded-full bg-wine-600 text-white shadow-lg"><it.icon className="size-5" /></span> : <it.icon className="size-5" />}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TopLinks({ isAdmin }: { isAdmin: boolean }) {
  const t = useTranslations("nav");
  const path = usePathname();
  const items = [
    { href: "/projects", label: t("projects") },
    { href: "/library", label: t("library") },
    ...(isAdmin ? [{ href: "/admin", label: t("admin") }] : []),
    { href: "/account", label: t("account") },
  ];
  return (
    <div className="hidden items-center gap-1 md:flex">
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={cn("rounded-lg px-3 py-1.5 text-sm font-medium", path.startsWith(it.href) ? "bg-wine-50 text-wine-700" : "text-muted hover:text-ink")}>{it.label}</Link>
      ))}
      <Link href="/projects/new" className="btn-primary ml-2 py-1.5"><Plus className="size-4" />{t("new")}</Link>
    </div>
  );
}
