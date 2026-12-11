"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Wine, CheckCircle2, CalendarCheck, CreditCard } from "lucide-react";
import { clientChangeAction, clientAcceptAction } from "@/server/actions/public";
import { requestVisitAction } from "@/server/actions/web";
import { quoteCopy } from "@/i18n/quote-copy";
import { money, dateFmt } from "@/lib/format";
import type { QuoteResult, Selections, Lang } from "@/domain/types";
import { cn } from "@/lib/utils";

export interface Opt { id: number; name: string; thumb: string | null }
export interface SelRow { label: string; name: string; thumb: string | null }

interface Props {
  token: string;
  lang: Lang;
  quote: QuoteResult;
  selections: Selections;
  rows: SelRow[];
  options: { wood: Opt[]; rack: Opt[]; display: Opt[]; door: Opt[] };
  canChange: boolean;
  accepted: { at: string } | null;
  expired: boolean;
  validUntil: string | null;
  print: boolean;
  /** Price is an estimate (self-service, or a standard size instead of measurements). */
  estimate: boolean;
  /** Self-service estimate: "Request a measurement visit" instead of Accept. */
  visit: { requested: boolean } | null;
  validityDays: number;
}

export function ClientQuote({ token, lang, quote: initialQuote, selections: initialSel, rows, options, canChange, accepted, expired, validUntil, print, estimate, visit, validityDays }: Props) {
  const c = quoteCopy(lang);
  const router = useRouter();
  const [quote, setQuote] = useState(initialQuote);
  const [sel, setSel] = useState(initialSel);
  const [pending, start] = useTransition();
  const [busyKind, setBusyKind] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const current = { wood: sel.woodSidesId ?? sel.woodBackId ?? sel.woodCeilingId, rack: sel.rackId, display: sel.displayId, door: sel.doorId };

  function change(kind: "wood" | "rack" | "display" | "door", itemId: number) {
    setBusyKind(kind); setError(null);
    start(async () => {
      const r = await clientChangeAction(token, { kind, itemId });
      if (r.ok) {
        setQuote(r.quote);
        setSel((s) => kind === "wood"
          ? { ...s, woodSidesId: s.woodSidesId || !(s.woodBackId || s.woodCeilingId) ? itemId : s.woodSidesId, woodBackId: s.woodBackId ? itemId : s.woodBackId, woodCeilingId: s.woodCeilingId ? itemId : s.woodCeilingId }
          : { ...s, [kind === "rack" ? "rackId" : kind === "display" ? "displayId" : "doorId"]: itemId });
        router.refresh();
      } else setError(r.error);
      setBusyKind(null);
    });
  }

  const [visitSent, setVisitSent] = useState(!!visit?.requested);
  function requestVisit() {
    start(async () => {
      const r = await requestVisitAction(token);
      if (r.ok) setVisitSent(true); else setError(c.web.errors.generic);
    });
  }

  function accept() {
    // The terms are part of what the client accepts.
    const terms = c.terms({ estimate, days: validityDays }).map((t) => `• ${t}`).join("\n");
    if (!confirm(`${c.acceptConfirm}\n\n${c.termsTitle}:\n${terms}`)) return;
    start(async () => {
      const r = await clientAcceptAction(token);
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  }

  const showChange = canChange && !print && !accepted && !expired;

  return (
    <div className="space-y-6">
      <section className="grid gap-6 md:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          <h2 className="h2">{c.yourSelections}</h2>
          <ul className="card divide-y divide-line">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-3 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.thumb ? <img src={r.thumb} alt="" className="size-14 shrink-0 rounded-lg object-cover" /> : <span className="size-14 shrink-0 rounded-lg bg-cream" />}
                <div className="min-w-0"><p className="text-xs uppercase tracking-wide text-muted">{r.label}</p><p className="font-medium">{r.name}</p></div>
              </li>
            ))}
          </ul>
        </div>

        <aside className={cn("card order-first h-fit space-y-3 p-5 md:order-none", !print && "md:sticky md:top-4")}>
          <p className="flex items-center gap-2 text-sm text-muted"><Wine className="size-4 text-gold-500" />{c.capacity}: <b className="text-ink">{quote.bottles} {c.bottles}</b></p>
          {estimate && <p className="rounded-lg bg-gold-50 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-gold-700">{c.estimateBadge}</p>}
          <div>
            <p className="text-sm text-muted">{c.price}</p>
            <p className="flex items-center gap-2 font-serif text-4xl font-semibold text-wine-700">{money(quote.total, lang)}{pending && <Loader2 className="size-5 animate-spin text-muted" />}</p>
          </div>
          <div className="space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><span>{c.deposit} ({quote.depositPct}%)</span><b>{money(quote.deposit, lang)}</b></div>
            <div className="flex justify-between text-muted"><span>{c.balance}</span><span>{money(quote.total - quote.deposit, lang)}</span></div>
            {validUntil && <div className="flex justify-between text-muted"><span>{c.validUntil}</span><span>{dateFmt(validUntil, lang)}</span></div>}
          </div>
          <div className="space-y-1.5 rounded-xl bg-cream p-3 text-sm print:break-inside-avoid">
            <p className="flex items-center gap-2 font-semibold text-wine-900"><CreditCard className="size-4 text-gold-500" />{c.financing.title}</p>
            <ul className="space-y-0.5">{c.financing.options.map((o) => <li key={o} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-gold-500" />{o}</li>)}</ul>
            <p className="text-xs text-muted">{c.financing.via} {c.financing.full}</p>
            <p className="text-[11px] text-muted">{c.financing.approval}</p>
          </div>
          {visit ? (
            visitSent ? (
              <p className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><CalendarCheck className="mt-0.5 size-5 shrink-0" />{c.visitSent}</p>
            ) : !print ? (
              <div className="space-y-1.5 no-print">
                <button type="button" onClick={requestVisit} disabled={pending} className="btn-primary w-full py-3.5 text-base"><CalendarCheck className="size-5" />{c.visit}</button>
                <p className="text-xs text-muted">{c.visitHelp}</p>
              </div>
            ) : null
          ) : accepted ? (
            <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
              <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5" />{c.accepted}</p>
              <p className="mt-1">{c.acceptedOn} {dateFmt(accepted.at, lang)}. {c.acceptedThanks}</p>
            </div>
          ) : expired ? (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{c.expired}</p>
          ) : !print && canChange ? (
            <button type="button" onClick={accept} disabled={pending} className="btn-primary w-full py-3.5 text-base no-print">{c.accept}</button>
          ) : null}
          {error && <p className="text-sm text-red-700">{error}</p>}
        </aside>
      </section>

      {showChange && (
        <section className="no-print space-y-4">
          <div>
            <h2 className="h2">{c.changeTitle}</h2>
            <p className="text-sm text-muted">{c.changeHelp}</p>
          </div>
          {(["wood", "rack", "display", "door"] as const).map((kind) => options[kind].length > 1 && (
            <div key={kind}>
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">{c.slots[kind]}{busyKind === kind && <Loader2 className="size-4 animate-spin text-muted" />}</p>
              <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2">
                {options[kind].map((o) => {
                  const on = current[kind] === o.id;
                  return (
                    <button key={o.id} type="button" disabled={pending || on} onClick={() => change(kind, o.id)}
                      className={cn("card w-32 shrink-0 overflow-hidden text-left transition", on ? "border-wine-600 ring-2 ring-wine-100" : "hover:border-wine-200")}>
                      <div className="relative aspect-square bg-cream">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {o.thumb && <img src={o.thumb} alt="" className="size-full object-cover" loading="lazy" />}
                        {on && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-wine-600 text-white"><Check className="size-3.5" /></span>}
                      </div>
                      <p className="line-clamp-2 p-2 text-xs font-medium">{o.name}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="text-xs text-muted">{c.changeNote}</p>
        </section>
      )}
    </div>
  );
}
