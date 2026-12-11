"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Check, Loader2, Wine } from "lucide-react";
import { quoteCopy } from "@/i18n/quote-copy";
import type { Lang } from "@/domain/types";
import { cn } from "@/lib/utils";

type StepKey = keyof ReturnType<typeof quoteCopy>["progress"]["steps"];

/** When each step is ticked off, as a share of the progress bar. The rendering is the long one. */
const STEPS = (climate: boolean): [StepKey, number][] => [
  ["materials", 0.05], ["measure", 0.1], ["racks", 0.16], ["wood", 0.23], ["pricing", 0.3], ["lights", 0.37],
  [climate ? "cooling" : "thermometer", 0.44], ["render", 0.9], ["final", 1.01],
];

/**
 * Shown on a new self-service estimate while its image is made. The bar eases toward 95% over the expected
 * time (it survives reloads: it counts from when the estimate was created) and the quote replaces this
 * screen as soon as the image is ready, or after `maxMs` in any case.
 */
export function EstimateProgress({ lang, token, firstName, climate, startedAt, expectedMs, maxMs }: {
  lang: Lang; token: string; firstName: string; climate: boolean; startedAt: number; expectedMs: number; maxMs: number;
}) {
  const p = quoteCopy(lang).progress;
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let stop = false;
    const check = async () => {
      if (stop) return;
      const late = Date.now() - startedAt > maxMs;
      try {
        const r = await fetch(`/q/${encodeURIComponent(token)}/status`, { cache: "no-store" });
        const j = (await r.json()) as { ready?: boolean };
        if (j.ready || late) {
          stop = true;
          setReady(true);
          setTimeout(() => router.refresh(), 900);
          return;
        }
      } catch { /* try again */ }
      if (late) { stop = true; router.refresh(); }
    };
    const h = setInterval(check, 3000);
    void check();
    return () => { stop = true; clearInterval(h); };
  }, [token, startedAt, maxMs, router]);

  const elapsed = Math.max(0, now - startedAt);
  const share = ready ? 1 : 0.95 * (1 - Math.exp((-2.3 * elapsed) / expectedMs));
  const steps = STEPS(climate);
  const current = ready ? steps.length : steps.findIndex(([, at]) => share < at);

  return (
    <main lang={lang} className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <Image src="/logo.png" alt="Closet Cellar" width={150} height={72} priority className="mx-auto mb-8" />
      <div className="card space-y-6 p-6">
        <div className="space-y-2 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-wine-50 text-wine-600">
            {ready ? <Check className="size-7" /> : <Wine className="size-7 motion-safe:animate-pulse" />}
          </span>
          <h1 className="font-serif text-2xl font-semibold leading-tight text-wine-900">{ready ? p.ready : p.title(firstName)}</h1>
          {!ready && <p className="text-sm text-muted">{p.sub}</p>}
        </div>

        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-cream" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
            <div className="h-full rounded-full bg-gradient-to-r from-wine-600 to-gold-500 transition-[width] duration-500 ease-out" style={{ width: `${Math.max(3, share * 100)}%` }} />
          </div>
          <p className="mt-1.5 text-right text-xs tabular-nums text-muted">{Math.round(share * 100)}%</p>
        </div>

        <ol className="space-y-2.5" aria-live="polite">
          {steps.map(([key], i) => {
            const done = i < current, on = i === current;
            return (
              <li key={key} className={cn("flex items-center gap-3 text-sm transition-colors duration-500", done ? "text-ink" : on ? "font-semibold text-wine-900" : "text-muted/60")}>
                <span className={cn("grid size-6 shrink-0 place-items-center rounded-full transition-colors duration-500",
                  done ? "bg-gold-500 text-white" : on ? "bg-wine-50 text-wine-600" : "border border-line")}>
                  {done ? <Check className="size-3.5" /> : on ? <Loader2 className="size-3.5 motion-safe:animate-spin" /> : null}
                </span>
                <span className={cn(on && "motion-safe:animate-pulse")}>{p.steps[key]}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="mt-5 text-center text-xs text-muted">{p.note}</p>
    </main>
  );
}
