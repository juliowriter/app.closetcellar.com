"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const TABS = ["", "catalog", "packages", "settings", "rendering", "library", "users", "affiliates"] as const;

export function AdminTabs() {
  const t = useTranslations("admin.tabs");
  const path = usePathname();
  return (
    <nav className="-mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-1">
      {TABS.map((tab) => {
        const href = `/admin${tab ? `/${tab}` : ""}`;
        const on = tab ? path.startsWith(href) : path === "/admin";
        return <Link key={tab} href={href} className={cn("chip shrink-0 px-3 py-1.5 text-sm", on && "chip-on")}>{t(tab || "overview")}</Link>;
      })}
    </nav>
  );
}
