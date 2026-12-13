"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { setLocaleAction } from "@/server/actions/auth";
import { LOCALES, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/utils";
import { Flag } from "@/components/ui/flag";
import { LOCALE_NAMES } from "@/i18n/locales";

export function LangSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={cn("inline-flex gap-0.5 rounded-full border border-line bg-white p-0.5", className)}>
      {LOCALES.map((l) => (
        <button key={l} type="button" disabled={pending} title={LOCALE_NAMES[l]} aria-label={LOCALE_NAMES[l]} aria-pressed={l === locale}
          onClick={() => start(async () => { await setLocaleAction(l as Locale); router.refresh(); })}
          className={cn("rounded-full px-2 py-1.5 transition", l === locale ? "bg-wine-100 ring-1 ring-wine-600" : "opacity-60 hover:opacity-100")}>
          <Flag locale={l} />
        </button>
      ))}
    </div>
  );
}
