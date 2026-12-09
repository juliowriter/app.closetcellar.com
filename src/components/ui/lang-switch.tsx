"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { setLocaleAction } from "@/server/actions/auth";
import { LOCALES, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";

export function LangSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={cn("inline-flex rounded-full border border-line bg-white p-0.5 text-xs", className)}>
      {LOCALES.map((l) => (
        <button key={l} type="button" disabled={pending}
          onClick={() => start(async () => { await setLocaleAction(l as Locale); router.refresh(); })}
          className={cn("rounded-full px-2.5 py-1 font-semibold uppercase", l === locale ? "bg-wine-600 text-white" : "text-muted")}>
          {l}
        </button>
      ))}
    </div>
  );
}
