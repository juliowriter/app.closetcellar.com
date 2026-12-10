"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ChevronLeft, Loader2, Snowflake, ShieldCheck } from "lucide-react";
import { quoteCopy } from "@/i18n/quote-copy";
import { submitEstimateAction } from "@/server/actions/web";
import { CellarTypePicker } from "@/components/ui/size-picker";
import { shrink } from "@/lib/shrink-image";
import { cn } from "@/lib/utils";
import { LIGHT_COLORS, type FloorChoice, type Lang, type CellarType, type CellarTypeDims } from "@/domain/types";
import type { WebState } from "@/domain/web-estimate";

export interface WebItem { id: number; type: "wood" | "rack" | "door" | "display" | "lighting"; name: string; thumb: string | null; climateReady: boolean; rackType: string | null }
export interface WebPackage {
  id: number; name: string; climate: boolean; summary: string; includes: string[];
  defaults: { woodId: number | null; rackId: number | null; doorId: number | null; displayId: number | null; lightingId: number | null; floor: FloorChoice };
}

const STEPS = ["room", "photo", "size", "package", "finishes", "contact"] as const;
type Step = (typeof STEPS)[number];
const LOCATIONS = ["kitchen", "hallway", "pantry", "under_stairs", "foyer", "dining", "game_room", "other"] as const;
const STORE = "cc_web_estimate_v2";

type Draft = Omit<WebState, "packageId"> & { packageId: number | null };

export function WebEstimate({ lang, sellerCode, items, packages, types, thumbs }: {
  lang: Lang; sellerCode: string | null; items: WebItem[]; packages: WebPackage[];
  types: Record<CellarType, CellarTypeDims>; thumbs: Partial<Record<CellarType, string>>;
}) {
  const c = quoteCopy(lang);
  const w = c.web;
  const router = useRouter();
  const [step, setStep] = useState<Step>("room");
  const [d, setD] = useState<Draft>({ lang, location: "kitchen", mode: "preset", type: null, dims: {}, packageId: null, floor: "none", lightColor: "warm" });
  const [photos, setPhotos] = useState<{ door?: Blob; door_open?: Blob }>({});
  const [previews, setPreviews] = useState<{ door?: string; door_open?: string }>({});
  const [contact, setContact] = useState({ name: "", email: "", phone: "", ack: false });
  const [error, setError] = useState<string | null>(null);
  const [suggest, setSuggest] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const loaded = useRef(false);

  // Keep the choices (not photos or contact details) if the page is reloaded.
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as { d: Draft; step: Step } | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring saved state once on mount
      if (saved?.d) { setD({ ...saved.d, lang }); if (STEPS.includes(saved.step) && saved.step !== "contact") setStep(saved.step); }
    } catch { /* ignore */ }
  }, [lang]);
  useEffect(() => { if (loaded.current) localStorage.setItem(STORE, JSON.stringify({ d, step })); }, [d, step]);

  const pkg = packages.find((p) => p.id === d.packageId) ?? null;
  const of = (type: WebItem["type"]) => items.filter((i) => i.type === type);
  const doors = useMemo(() => items.filter((i) => i.type === "door" && (!pkg?.climate || i.climateReady)), [items, pkg]);
  const thermometers = of("display");

  const set = (patch: Partial<Draft>) => { setError(null); setD((x) => ({ ...x, ...patch })); };
  const pickPackage = (p: WebPackage) => set({
    packageId: p.id, woodId: p.defaults.woodId, rackId: p.defaults.rackId, doorId: p.defaults.doorId,
    displayId: p.climate ? null : p.defaults.displayId ?? thermometers[0]?.id ?? null, floor: p.defaults.floor,
  });

  const sizeOk = !!d.type && (d.mode === "preset" || !!(d.dims?.widthIn && d.dims?.depthIn && d.dims?.heightIn));
  const canNext: Record<Step, boolean> = { room: true, photo: true, size: sizeOk, package: !!pkg, finishes: true, contact: true };
  const idx = STEPS.indexOf(step);
  const go = (n: number) => { setError(null); setStep(STEPS[Math.max(0, Math.min(STEPS.length - 1, n))]); window.scrollTo({ top: 0, behavior: "smooth" }); };

  async function addPhoto(shot: "door" | "door_open", f: File | undefined) {
    if (!f) return;
    const blob = await shrink(f);
    setPhotos((p) => ({ ...p, [shot]: blob }));
    setPreviews((p) => { if (p[shot]) URL.revokeObjectURL(p[shot]!); return { ...p, [shot]: URL.createObjectURL(blob) }; });
  }

  function submit() {
    setError(null); setSuggest(null);
    if (!contact.ack) { setError(w.errors.ack); return; }
    start(async () => {
      const fd = new FormData();
      fd.set("state", JSON.stringify({ ...d, packageId: d.packageId }));
      fd.set("name", contact.name); fd.set("email", contact.email); fd.set("phone", contact.phone);
      if (contact.ack) fd.set("ack", "on");
      fd.set("website", (document.getElementById("cc-website") as HTMLInputElement | null)?.value ?? "");
      if (sellerCode) fd.set("s", sellerCode);
      for (const shot of ["door", "door_open"] as const) if (photos[shot]) fd.set(shot, new File([photos[shot]!], `${shot}.jpg`, { type: "image/jpeg" }));
      try {
        const r = await submitEstimateAction(fd);
        if (r.ok) { localStorage.removeItem(STORE); router.push(r.url); return; }
        setError(w.errors[r.error] ?? w.errors.generic);
        if (r.suggestion) setSuggest(r.suggestion);
      } catch {
        setError(w.errors.generic);
      }
    });
  }

  return (
    <div className="space-y-5">
      {idx === 0 && (
        <div>
          <h1 className="h1">{w.title}</h1>
          <p className="mt-1 text-muted">{w.intro}</p>
        </div>
      )}
      <ol className="flex gap-1" aria-label="Progress">
        {STEPS.map((s, i) => <li key={s} className={cn("h-1.5 flex-1 rounded-full", i <= idx ? "bg-wine-600" : "bg-line")} title={w.steps[s]} />)}
      </ol>
      <p className="text-xs uppercase tracking-wide text-muted">{idx + 1}/{STEPS.length} · {w.steps[step]}</p>

      {step === "room" && (
        <section className="space-y-3">
          <h2 className="h2">{w.roomTitle}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {LOCATIONS.map((l) => <Card key={l} on={d.location === l} onClick={() => set({ location: l })} className="p-4 font-medium">{w.rooms[l]}</Card>)}
          </div>
        </section>
      )}

      {step === "photo" && (
        <section className="space-y-3">
          <h2 className="h2">{w.photoTitle}</h2>
          <p className="text-sm text-muted">{w.photoHelp}</p>
          <div className="grid grid-cols-2 gap-3">
            {(["door", "door_open"] as const).map((shot) => (
              <label key={shot} className="card block cursor-pointer overflow-hidden">
                {previews[shot]
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={previews[shot]} alt="" className="aspect-[3/4] w-full object-cover" />
                  : <div className="grid aspect-[3/4] w-full place-items-center bg-cream text-muted"><Camera className="size-8" /></div>}
                <span className="flex items-center justify-between gap-2 p-2.5 text-sm">
                  <b>{shot === "door" ? w.photoClosed : w.photoOpen}</b>
                  <span className="text-wine-600 underline">{previews[shot] ? w.photoChange : w.photoAdd}</span>
                </span>
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void addPhoto(shot, e.target.files?.[0]); e.target.value = ""; }} />
              </label>
            ))}
          </div>
          <p className="text-sm text-muted">{w.photoSkip}</p>
        </section>
      )}

      {step === "size" && (
        <section className="space-y-3">
          <h2 className="h2">{w.typeTitle}</h2>
          <CellarTypePicker types={types} thumbs={thumbs} value={d.type ?? null} onChange={(p) => set({ type: p })}
            labels={{ name: (p) => w.sizeNames[p], desc: (p) => w.sizeDesc[p], approx: w.approx }} />
          <h3 className="pt-2 font-semibold">{w.sizeTitle}</h3>
          <div className="flex gap-1.5">
            {(["preset", "measured"] as const).map((m) => (
              <button key={m} type="button" onClick={() => set({ mode: m })} className={cn("chip px-3 py-1.5 text-sm", d.mode === m && "chip-on")}>{m === "preset" ? w.sizePreset : w.sizeMeasured}</button>
            ))}
          </div>
          {d.mode === "measured" && (
            <div className="card space-y-3 p-4">
              <div className="grid grid-cols-3 gap-2">
                {(["widthIn", "depthIn", "heightIn"] as const).map((k) => (
                  <NumField key={k} label={k === "widthIn" ? w.width : k === "depthIn" ? w.depth : w.height} value={d.dims?.[k]} onChange={(v) => set({ dims: { ...d.dims, [k]: v } })} unit={c.in} />
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <NumField label={w.doorWidth} value={d.dims?.doorWidthIn} onChange={(v) => set({ dims: { ...d.dims, doorWidthIn: v } })} unit={c.in} />
                <NumField label={w.doorHeight} value={d.dims?.doorHeightIn} onChange={(v) => set({ dims: { ...d.dims, doorHeightIn: v } })} unit={c.in} />
              </div>
            </div>
          )}
          <p className="text-xs text-muted">{w.sizeHelp}</p>
        </section>
      )}

      {step === "package" && (
        <section className="space-y-3">
          <h2 className="h2">{w.packageTitle}</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {packages.map((p) => (
              <Card key={p.id} on={d.packageId === p.id} onClick={() => pickPackage(p)} className="p-4">
                <p className="flex items-center gap-1.5 font-serif text-xl font-semibold text-wine-900">{p.name}{p.climate && <Snowflake className="size-4 text-sky-600" />}</p>
                <p className="mt-1 text-sm text-muted">{p.summary}</p>
                <ul className="mt-2 space-y-0.5 text-xs">{p.includes.map((x, i) => <li key={i} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-gold-500" />{x}</li>)}</ul>
              </Card>
            ))}
          </div>
          <p className="text-xs text-muted">{w.noPrice}</p>
          <div className="card bg-wine-50/50 p-4 text-sm"><p className="font-semibold">{c.displayVsClimateTitle}</p><p className="mt-1 text-muted">{c.displayVsClimate}</p></div>
        </section>
      )}

      {step === "finishes" && pkg && (
        <section className="space-y-5">
          <h2 className="h2">{w.finishesTitle}</h2>
          <div className="space-y-2"><h3 className="font-semibold">{c.slots.wood}</h3><ItemGrid list={of("wood")} value={d.woodId} onPick={(id) => set({ woodId: id })} /></div>
          <div className="space-y-2"><h3 className="font-semibold">{c.slots.rack}</h3><ItemGrid list={of("rack")} value={d.rackId} onPick={(id) => set({ rackId: id })} /></div>
          <div className="space-y-2"><h3 className="font-semibold">{c.slots.door}</h3><ItemGrid list={doors} value={d.doorId} onPick={(id) => set({ doorId: id })} /></div>
          {!pkg.climate && thermometers.length > 1 && (
            <div className="space-y-2"><h3 className="font-semibold">{c.slots.display}</h3><ItemGrid list={thermometers} value={d.displayId} onPick={(id) => set({ displayId: id })} /></div>
          )}
          <div className="space-y-2">
            <h3 className="font-semibold">{w.lightTitle}</h3>
            <p className="text-xs text-muted">{c.lightHelp}</p>
            <div className="flex flex-wrap gap-1.5">
              {LIGHT_COLORS.map((l) => <button key={l} type="button" onClick={() => set({ lightColor: l })} className={cn("chip px-3 py-1.5 text-sm", (d.lightColor ?? "warm") === l && "chip-on")}><span className={cn("size-3 rounded-full", l === "warm" ? "bg-amber-300" : l === "neutral" ? "bg-yellow-50 ring-1 ring-line" : "bg-sky-100 ring-1 ring-line")} />{c.lightColors[l]}</button>)}
            </div>
          </div>
          <div className="space-y-2">
            <h3 className="font-semibold">{c.slots.floor}</h3>
            <div className="flex flex-wrap gap-1.5">
              {(["none", "flat", "elevated"] as const).map((f) => <button key={f} type="button" onClick={() => set({ floor: f })} className={cn("chip px-3 py-1.5 text-sm", d.floor === f && "chip-on")}>{c.floor[f]}</button>)}
            </div>
          </div>
          <p className="text-xs text-muted">{w.noPrice}</p>
        </section>
      )}

      {step === "contact" && (
        <section className="space-y-4">
          <h2 className="h2">{w.contactTitle}</h2>
          <div className="card space-y-3 p-4">
            <Field label={w.name} value={contact.name} onChange={(v) => setContact({ ...contact, name: v })} autoComplete="name" />
            <Field label={w.email} value={contact.email} onChange={(v) => { setContact({ ...contact, email: v }); setSuggest(null); }} type="email" autoComplete="email" inputMode="email" />
            {suggest && (
              <button type="button" onClick={() => { setContact({ ...contact, email: suggest }); setSuggest(null); setError(null); }} className="text-sm text-wine-700 underline">{w.didYouMean(suggest)}</button>
            )}
            <Field label={w.phone} value={contact.phone} onChange={(v) => setContact({ ...contact, phone: v })} type="tel" autoComplete="tel" inputMode="tel" hint={w.phoneHelp} />
            {/* Honeypot: hidden from people, filled by bots. */}
            <input id="cc-website" name="website" tabIndex={-1} autoComplete="off" className="absolute -left-[9999px] h-0 w-0 opacity-0" aria-hidden="true" />
          </div>
          <div className="card space-y-2 bg-cream/60 p-4 text-sm">
            <p className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="size-4 text-wine-600" />{c.termsTitle}</p>
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted">{c.terms({ estimate: true, days: 30 }).slice(0, -1).map((x, i) => <li key={i}>{x}</li>)}</ul>
            <label className="flex items-start gap-2 pt-1"><input type="checkbox" checked={contact.ack} onChange={(e) => setContact({ ...contact, ack: e.target.checked })} className="mt-0.5 size-5 shrink-0 accent-wine-600" /><span>{c.ack}</span></label>
          </div>
          <p className="text-xs text-muted">{w.privacy}</p>
        </section>
      )}

      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <div className="flex items-center justify-between gap-2 pt-2">
        {idx > 0 ? <button type="button" onClick={() => go(idx - 1)} disabled={pending} className="btn-ghost"><ChevronLeft className="size-4" />{w.back}</button> : <span />}
        {step === "contact" ? (
          <button type="button" onClick={submit} disabled={pending || !contact.name || !contact.email || !contact.phone} className="btn-gold px-6 py-3 text-base">
            {pending ? <><Loader2 className="size-5 animate-spin" />{w.submitting}</> : w.submit}
          </button>
        ) : (
          <button type="button" onClick={() => (canNext[step] ? go(idx + 1) : setError(step === "size" ? w.errors.size : w.errors.package))} className="btn-primary px-6">{w.next}</button>
        )}
      </div>
    </div>
  );
}

function NumField({ label, value, onChange, unit }: { label: string; value?: number; onChange: (v: number | undefined) => void; unit: string }) {
  return (
    <label className="block text-sm">
      <span className="label">{label}</span>
      <span className="relative block">
        <input inputMode="decimal" defaultValue={value ?? ""} onChange={(e) => { const n = Number(e.target.value.replace(",", ".")); onChange(e.target.value && Number.isFinite(n) && n > 0 ? n : undefined); }} className="input pr-10" />
        <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-xs text-muted">{unit}</span>
      </span>
    </label>
  );
}

function Field({ label, value, onChange, type = "text", hint, ...rest }: { label: string; value: string; onChange: (v: string) => void; type?: string; hint?: string; autoComplete?: string; inputMode?: "email" | "tel" | "text" }) {
  return (
    <label className="block text-sm">
      <span className="label">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="input" required {...rest} />
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

function Card({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn("card relative overflow-hidden text-left transition", on ? "border-wine-600 ring-2 ring-wine-100" : "hover:border-wine-200", className)}>
      {on && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-wine-600 text-white"><Check className="size-4" /></span>}
      {children}
    </button>
  );
}

function ItemGrid({ list, value, onPick }: { list: WebItem[]; value: number | null | undefined; onPick: (id: number) => void }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {list.map((i) => (
        <Card key={i.id} on={value === i.id} onClick={() => onPick(i.id)}>
          {i.thumb
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={i.thumb} alt="" className="aspect-[4/3] w-full object-cover" />
            : <div className="grid aspect-[4/3] w-full place-items-center bg-cream p-3 text-center font-serif text-wine-800/70">{i.name}</div>}
          <p className="p-2.5 text-sm font-medium">{i.name}</p>
        </Card>
      ))}
    </div>
  );
}
