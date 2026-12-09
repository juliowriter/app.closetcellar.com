"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export const STEPS = ["client", "photos", "measurements", "package", "options", "quote", "renders", "send"] as const;

export function Stepper({ projectId, done }: { projectId: number; done: Record<string, boolean> }) {
  const t = useTranslations("steps");
  const path = usePathname();
  const current = STEPS.find((s) => path.endsWith(`/${s}`)) ?? "client";
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    ref.current?.querySelector("[data-current=true]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [current]);
  return (
    <ol ref={ref} className="no-print -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
      {STEPS.map((s, i) => {
        const on = s === current;
        return (
          <li key={s} data-current={on} className="shrink-0">
            <Link href={`/projects/${projectId}/${s}`} className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold",
              on ? "border-wine-600 bg-wine-600 text-white" : done[s] ? "border-wine-200 bg-wine-50 text-wine-700" : "border-line bg-white text-muted")}>
              <span className={cn("grid size-4 place-items-center rounded-full text-[10px]", on ? "bg-white/20" : done[s] ? "bg-wine-600 text-white" : "bg-cream")}>
                {done[s] && !on ? <Check className="size-3" /> : i + 1}
              </span>
              {t(s)}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
