import Image from "next/image";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Check, Loader2, ShieldCheck, Snowflake } from "lucide-react";
import { RendersRefresher } from "@/components/quote/renders-refresher";
import { EstimateProgress } from "@/components/quote/estimate-progress";
import { GoogleTag } from "@/components/google-tag";
import { getProjectByToken, projectPhotos, projectRenderings } from "@/server/projects";
import { clientCatalog, clientOptions, latestQuote, recordView } from "@/server/quotes";
import { getPackage } from "@/server/catalog";
import { getSession } from "@/server/auth/session";
import { fileUrl } from "@/server/storage";
import { db } from "@/server/db";
import { users } from "@/server/db/schema";
import { effectiveLayout, publicQuote } from "@/domain/pricing";
import { quoteCopy } from "@/i18n/quote-copy";
import { dateFmt, quoteNumber } from "@/lib/format";
import { ClientQuote, type Opt, type SelRow } from "@/components/quote/client-quote";
import type { Lang, PriceItem } from "@/domain/types";

export const dynamic = "force-dynamic";
const PROGRESS_MAX_MS = 2 * 60_000;
const ageMs = (d: Date | string) => Date.now() - new Date(d).getTime();
export const metadata = { title: "Quote", robots: { index: false, follow: false } };

export default async function ClientQuotePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ print?: string }> }) {
  const { token } = await params;
  const print = (await searchParams).print === "1";
  const row = await getProjectByToken(token);
  if (!row) notFound();
  const { project, client } = row;
  const lang = (client.language ?? "en") as Lang;
  const c = quoteCopy(lang);
  const quote = await latestQuote(project.id);
  if (!quote?.sentAt) {
    return <main className="mx-auto max-w-md p-10 text-center"><Image src="/logo.png" alt="Closet Cellar" width={180} height={86} className="mx-auto mb-6" /><p>{c.notReady}</p></main>;
  }

  const session = await getSession();
  if (!session && !print) await recordView(project, client).catch(() => {});

  const [photos, renders, pkg, { all, active }, [seller]] = await Promise.all([
    projectPhotos(project.id), projectRenderings(project.id), getPackage(project.packageId), clientCatalog(),
    db.select({ name: users.name, email: users.email, phone: users.phone }).from(users).where(eq(users.id, project.sellerId)),
  ]);
  const closedPhoto = photos.find((p) => p.shotType === "door");
  const openPhoto = photos.find((p) => p.shotType === "door_open");
  const done = renders.filter((r) => r.status === "done" && r.fileKey);
  const pending = renders.some((r) => r.status === "queued" || r.status === "running");
  // A new self-service estimate shows a progress screen until its image is ready (at most PROGRESS_MAX_MS).
  const age = ageMs(project.createdAt);
  if (project.source === "web" && pending && !print && age < PROGRESS_MAX_MS) {
    const waiting = renders.filter((r) => r.status === "queued" || r.status === "running").length;
    return (
      <>
        <EstimateProgress lang={lang} token={token} firstName={client.name.split(" ")[0] ?? ""} climate={!!pkg?.climate}
          startedAt={new Date(project.createdAt).getTime()} expectedMs={Math.max(1, waiting) * 50_000} maxMs={PROGRESS_MAX_MS} />
        <GoogleTag />
      </>
    );
  }
  // Renders come in pairs (door closed + door open). Favourites pick pairs; newest pairs first.
  const batches = new Map<string, typeof done>();
  for (const r of done) batches.set(r.batchId, [...(batches.get(r.batchId) ?? []), r]);
  const allPairs = [...batches.values()].map((b) => [...b].sort((a, z) => (a.doorState === "closed" ? -1 : 1) - (z.doorState === "closed" ? -1 : 1)));
  const pairs = (allPairs.some((b) => b.some((r) => r.favorite)) ? allPairs.filter((b) => b.some((r) => r.favorite)) : allPairs).slice(0, print ? 1 : 3);
  const fromTemplate = pairs.some((b) => b.some((r) => r.params?.templateRefId));

  const snap = quote.snapshot;
  const sel = snap.selections ?? {};
  const q = publicQuote(quote.result);
  const byId = new Map<number, PriceItem>([...all.map((i) => [i.id, i] as const), ...snap.items.map((i) => [i.id, i] as const)]);
  // Photos come from the live catalog first, so photos added after the quote was sent still show.
  const live = new Map(all.map((i) => [i.id, i] as const));
  const thumb = (id?: number | null) => { const k = id ? live.get(id)?.images?.[0] ?? byId.get(id)?.images?.[0] : null; return k ? fileUrl(k) : null; };
  const name = (id?: number | null) => (id ? byId.get(id)?.name ?? "" : "");

  const rows: SelRow[] = [];
  const woods = [sel.woodSidesId, sel.woodBackId, sel.woodCeilingId];
  if (woods.every((w) => w && w === woods[0])) rows.push({ label: c.slots.wood, name: name(woods[0]), thumb: thumb(woods[0]) });
  else {
    if (sel.woodSidesId) rows.push({ label: c.slots.woodSides, name: name(sel.woodSidesId), thumb: thumb(sel.woodSidesId) });
    if (sel.woodBackId) rows.push({ label: c.slots.woodBack, name: name(sel.woodBackId), thumb: thumb(sel.woodBackId) });
    if (sel.woodCeilingId) rows.push({ label: c.slots.woodCeiling, name: name(sel.woodCeilingId), thumb: thumb(sel.woodCeilingId) });
  }
  const meas = snap.measurements ?? {};
  if (sel.rackId) rows.push({ label: `${c.slots.rack} · ${c.layout[effectiveLayout(meas, sel)]}`, name: name(sel.rackId), thumb: thumb(sel.rackId) });
  if (sel.doorId) rows.push({ label: c.slots.door, name: name(sel.doorId), thumb: thumb(sel.doorId) });
  // Only when it is priced (Climate cellars have no separate thermometer).
  if (sel.displayId && q.lines.some((l) => l.kind === "display")) rows.push({ label: c.slots.display, name: name(sel.displayId), thumb: thumb(sel.displayId) });
  if (sel.lightingId) rows.push({ label: c.slots.lighting, name: `${c.ledStrips} · ${c.lightColors[sel.lightColor ?? "warm"]}`, thumb: thumb(sel.lightingId) });
  const cooling = q.lines.find((l) => l.kind === "cooling");
  if (cooling) rows.push({ label: c.slots.cooling, name: cooling.name, thumb: thumb(cooling.itemId) });
  if (sel.floor && sel.floor !== "none") rows.push({ label: c.slots.floor, name: c.floor[sel.floor], thumb: thumb(q.lines.find((l) => l.kind === "floor")?.itemId) });
  for (const l of q.lines.filter((x) => x.kind === "insulation" || x.kind === "addon")) rows.push({ label: c.slots.addons, name: l.name, thumb: thumb(l.itemId) });

  const opts = clientOptions(active, all, sel, snap);
  const toOpt = (i: PriceItem): Opt => ({ id: i.id, name: i.name, thumb: i.images?.[0] ? fileUrl(i.images[0]) : null });
  const options = { wood: opts.wood.map(toOpt), rack: opts.rack.map(toOpt), display: opts.display.map(toOpt), door: opts.door.map(toOpt) };

  const copy = pkg?.copy[lang] ?? pkg?.copy.en;
  const expired = !!quote.validUntil && quote.validUntil < new Date() && project.status === "sent";
  const acceptedQuote = project.status !== "sent" && project.status !== "draft" && project.status !== "lost";
  const m = snap.measurements ?? {};
  const web = project.source === "web";
  const estimate = web || !!m.estimated;
  const validityDays = quote.validUntil ? Math.max(1, Math.round((quote.validUntil.getTime() - new Date(quote.sentAt).getTime()) / 86400_000)) : 30;
  const doubleDoor = (m.doorCount ?? 1) === 2;
  const doorRow = rows.find((x) => x.label === c.slots.door);
  if (doorRow && doubleDoor) doorRow.name = `${doorRow.name} (${c.doubleDoors})`;
  if (doorRow && m.sidePanel) doorRow.name = `${doorRow.name} (${c.sidePanel})`;
  const stateLabel = (s: string) => (s === "open" ? c.doorOpen : c.doorClosed);

  return (
    <main lang={lang} className="mx-auto max-w-5xl px-4 pb-16 pt-6 print:max-w-none print:px-0 print:pt-0">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
        <Image src="/logo.png" alt="Closet Cellar" width={190} height={91} priority />
        <div className="text-right text-sm">
          <p className="font-serif text-2xl font-semibold text-wine-900">{c.quote} {quoteNumber(project.id, quote.version, project.createdAt)}</p>
          <p className="text-muted">{c.quoteFor} <b className="text-ink">{client.name}</b></p>
          <p className="text-muted">{c.date}: {dateFmt(quote.sentAt, lang)}</p>
        </div>
      </header>

      {estimate && (
        <section className="mb-6 rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm print:break-inside-avoid">
          <p className="flex items-center gap-2 font-semibold text-gold-800"><ShieldCheck className="size-5" />{c.estimateBadge}</p>
          <p className="mt-1 text-ink/80">{c.terms({ estimate: true, days: validityDays })[0]} {c.terms({ estimate: true, days: validityDays })[1]}</p>
          {m.cellarType && m.estimated && <p className="mt-1 text-ink/80">{c.presetNote(c.sizes[m.cellarType] ?? m.cellarType)}</p>}
        </section>
      )}

      {(closedPhoto || openPhoto) && (
        <section className="mb-4 grid grid-cols-2 gap-3 print:break-inside-avoid">
          {([["closed", closedPhoto], ["open", openPhoto]] as const).map(([st, ph]) => ph ? (
            <figure key={st}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={fileUrl(ph.fileKey)} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
              <figcaption className="mt-1.5 text-sm text-muted">{c.today} · {stateLabel(st)}</figcaption>
            </figure>
          ) : <div key={st} />)}
        </section>
      )}

      {pairs.length > 0 && (
        <section className="mb-8 space-y-4">
          {pairs.map((pair, pi) => (
            <div key={pair[0].batchId} className={`grid gap-3 ${pair.length > 1 ? "grid-cols-2" : "mx-auto max-w-2xl grid-cols-1"} ${pi > 0 ? "print:break-inside-avoid" : ""}`}>
              {pair.map((r) => (
                <figure key={r.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={fileUrl(r.fileKey!)} alt="" className={`w-full rounded-2xl object-cover ${r.aspect === "portrait" ? "aspect-[4/5]" : "aspect-square"} sm:aspect-[4/3]`} />
                  <figcaption className="mt-1.5 text-sm text-muted">{c.after} · {stateLabel(r.doorState)} · {c.concept}</figcaption>
                </figure>
              ))}
            </div>
          ))}
          {fromTemplate && !(closedPhoto || openPhoto) && <p className="text-xs text-muted">{c.templateNote}</p>}
        </section>
      )}
      {!print && pending && (
        <p className="mb-8 flex items-center gap-2 rounded-xl bg-cream p-4 text-sm"><Loader2 className="size-5 animate-spin text-wine-600" />{c.rendersPending}<RendersRefresher /></p>
      )}
      {web && !pending && pairs.length === 0 && <p className="mb-8 rounded-xl bg-cream p-4 text-sm">{c.rendersLater}</p>}

      <section className="mb-8 grid gap-4 md:grid-cols-2 print:break-inside-avoid">
        {pkg && (
          <div className="card p-5">
            <p className="text-xs uppercase tracking-wide text-muted">{c.package}</p>
            <h2 className="h2 flex items-center gap-2">{pkg.name}{pkg.climate && <Snowflake className="size-5 text-sky-600" />}</h2>
            {copy?.summary && <p className="mt-1 text-sm text-muted">{copy.summary}</p>}
            {copy?.includes?.length ? (
              <>
                <p className="mb-1.5 mt-4 text-sm font-semibold">{c.included}</p>
                <ul className="space-y-1 text-sm">{copy.includes.map((x, i) => <li key={i} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-gold-500" />{x}</li>)}</ul>
              </>
            ) : null}
            <p className="mt-4 text-sm"><b>{c.installTime}:</b> {pkg.installDays} {c.days}</p>
            {m.widthIn && m.depthIn && m.heightIn ? <p className="text-sm text-muted">{c.measurements}: {m.widthIn} × {m.depthIn} × {m.heightIn} {c.in}{m.estimated ? ` (≈)` : ""}{doubleDoor ? ` · ${c.doubleDoors}` : ""}</p> : null}
          </div>
        )}
        <div className="card bg-wine-50/50 p-5">
          <h3 className="mb-1.5 font-serif text-xl font-semibold text-wine-900">{c.displayVsClimateTitle}</h3>
          <p className="text-sm leading-relaxed">{c.displayVsClimate}</p>
          {quote.validUntil && <p className="mt-4 text-xs text-muted">{c.validity(validityDays)}</p>}
        </div>
      </section>

      <ClientQuote token={token} lang={lang} quote={q} selections={sel} rows={rows} options={options}
        canChange={project.status === "sent" && !web} estimate={estimate} visit={web ? { requested: !!project.visitRequestedAt } : null} validityDays={validityDays}
        accepted={acceptedQuote ? { at: (quote.acceptedAt ?? quote.sentAt).toISOString() } : null}
        expired={expired} validUntil={quote.validUntil?.toISOString() ?? null} print={print} />

      <section className="mt-10 rounded-2xl border border-line p-5 text-sm print:break-inside-avoid">
        <h2 className="mb-2 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4 text-wine-600" />{c.termsTitle}</h2>
        <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted">{c.terms({ estimate, days: validityDays }).map((t, i) => <li key={i}>{t}</li>)}</ul>
      </section>

      <footer className="mt-6 border-t border-line pt-5 text-sm text-muted">
        {seller && <p>{c.contact} <b className="text-ink">{seller.name}</b>{seller.phone ? ` · ${seller.phone}` : ""} · {seller.email}</p>}
        {!print && <p className="no-print mt-3"><a href={`/q/${token}/pdf`} className="text-wine-600 underline">{c.downloadPdf}</a></p>}
      </footer>
      {!print && <GoogleTag />}
    </main>
  );
}
