"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Loader2, AlertTriangle, Snowflake, Ban } from "lucide-react";
import { updateSelectionsAction } from "@/server/actions/projects";
import { LIGHT_COLORS, type QuoteResult, type Selections, type CatalogType, type CatalogAttrs } from "@/domain/types";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface OptionItem { id: number; type: CatalogType; name: string; price: number; attrs: CatalogAttrs; thumb: string | null; placeholder: boolean }

type Surface = "all" | "woodSidesId" | "woodBackId" | "woodCeilingId";

function priceLabel(it: OptionItem, locale: string, t: (k: string) => string) {
  const p = money(it.price, locale, it.price % 1 !== 0);
  if (it.type === "wood") return `${p}${t("perSqft")}`;
  if (it.type === "rack") return `${p}${t("perUnit")}`;
  if (it.type === "addon") return it.attrs.basis === "sqft" ? `${p}${t("perSqft")}` : it.attrs.basis === "hour" ? `${p}${t("perHour")}` : p;
  return p;
}

function Card({ item, on, onClick, locale, extra, disabled }: { item: OptionItem; on: boolean; onClick: () => void; locale: string; extra?: React.ReactNode; disabled?: boolean }) {
  const t = useTranslations("options");
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn("card relative flex flex-col overflow-hidden text-left transition", on ? "border-wine-600 ring-2 ring-wine-100" : "hover:border-wine-200")}>
      <div className="relative aspect-[4/3] w-full bg-cream">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {item.thumb ? <img src={item.thumb} alt="" className="size-full object-cover" loading="lazy" /> : <span className="absolute inset-0 grid place-items-center px-2 text-center font-serif text-lg text-wine-700/60">{item.name}</span>}
        {on && <span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-wine-600 text-white"><Check className="size-4" /></span>}
      </div>
      <div className="p-2.5">
        <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.name}</p>
        <p className="text-xs text-muted">{priceLabel(item, locale, t)}</p>
        {extra}
      </div>
    </button>
  );
}

function NoneCard({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("card flex min-h-32 flex-col items-center justify-center gap-2 p-3 text-sm text-muted", on && "border-wine-600 ring-2 ring-wine-100 text-wine-700")}>
      <Ban className="size-5" />{label}
    </button>
  );
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-3"><h2 className="h2 text-xl">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

const grid = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5";

export function OptionsEditor({ projectId, items, initial, climate, initialQuote }: {
  projectId: number; items: OptionItem[]; initial: Selections; climate: boolean; initialQuote: QuoteResult;
}) {
  const t = useTranslations("options");
  const tw = useTranslations("warnings");
  const locale = useLocale();
  const [sel, setSel] = useState<Selections>(initial);
  const [quote, setQuote] = useState<QuoteResult>(initialQuote);
  const [surface, setSurface] = useState<Surface>("all");
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);

  const of = (type: CatalogType) => items.filter((i) => i.type === type);
  const addonsByCode = (code: string) => items.find((i) => i.type === "addon" && i.attrs.code === code);

  function save(patch: Selections) {
    const next = { ...sel, ...patch };
    setSel(next);
    start(async () => {
      try { setQuote(await updateSelectionsAction(projectId, patch)); setErr(false); } catch { setErr(true); }
    });
  }

  // Wood per surface
  const woodValue = surface === "all"
    ? (sel.woodSidesId === sel.woodBackId && sel.woodBackId === sel.woodCeilingId ? sel.woodSidesId : undefined)
    : sel[surface];
  const pickWood = (id: number | null) => save(surface === "all" ? { woodSidesId: id, woodBackId: id, woodCeilingId: id } : { [surface]: id });

  // Racks grouped by type
  const racks = of("rack");
  const rackTypes = Array.from(new Set(racks.map((r) => r.attrs.rackType ?? "peg")));
  const rackLine = quote.lines.find((l) => l.kind === "rack");

  const coolingLine = quote.lines.find((l) => l.kind === "cooling");
  const extraAddons = of("addon").filter((a) => !["floor_flat", "floor_elevated", "insulation", "trip_fee"].includes(a.attrs.code ?? ""));
  const addonQty = (id: number) => sel.addons?.find((a) => a.id === id)?.qty;
  const toggleAddon = (a: OptionItem) => {
    const has = sel.addons?.some((x) => x.id === a.id);
    save({ addons: has ? (sel.addons ?? []).filter((x) => x.id !== a.id) : [...(sel.addons ?? []), { id: a.id, qty: a.attrs.defaultQty || 1 }] });
  };
  const setQty = (id: number, qty: number) => save({ addons: (sel.addons ?? []).map((x) => (x.id === id ? { ...x, qty } : x)) });

  return (
    <div className="space-y-8">
      <div className="sticky top-14 z-10 -mx-4 flex min-h-8 items-center gap-2 bg-cream/90 px-4 py-1 text-xs backdrop-blur">
        {pending ? <span className="flex items-center gap-1.5 text-muted"><Loader2 className="size-3.5 animate-spin" />{t("updating")}</span>
          : err ? <span className="text-red-700">{t("saveError")}</span> : <span className="text-emerald-700">{t("saved")}</span>}
      </div>

      {quote.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {quote.warnings.map((w) => <p key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" />{tw.has(w) ? tw(w) : w}</p>)}
        </div>
      )}

      <Section title={t("wood")}>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "woodSidesId", "woodBackId", "woodCeilingId"] as Surface[]).map((s) => (
            <button key={s} type="button" onClick={() => setSurface(s)} className={cn("chip", surface === s && "chip-on")}>{t(`surface.${s}`)}</button>
          ))}
        </div>
        <p className="text-xs text-muted">{t("woodHelp")}</p>
        <div className={grid}>
          {of("wood").map((w) => <Card key={w.id} item={w} locale={locale} on={woodValue === w.id} onClick={() => pickWood(w.id)}
            extra={surface === "all" ? <WoodWhere sel={sel} id={w.id} /> : null} />)}
          <NoneCard on={surface !== "all" && !sel[surface]} onClick={() => pickWood(null)} label={t("noCladding")} />
        </div>
      </Section>

      <Section title={t("racks")} aside={rackLine && <span className="text-sm text-muted">{t("rackSummary", { units: quote.rackUnits, bottles: quote.bottles })}</span>}>
        <p className="text-xs text-muted">{t("layoutByType")}</p>
        {rackTypes.map((rt) => (
          <div key={rt} className="space-y-2">
            <p className="text-sm font-medium text-muted">{t(`rackType.${rt}`)}</p>
            <div className={grid}>
              {racks.filter((r) => (r.attrs.rackType ?? "peg") === rt).map((r) => (
                <Card key={r.id} item={r} locale={locale} on={sel.rackId === r.id} onClick={() => save({ rackId: r.id })}
                  extra={<p className="text-[11px] text-muted">{t("bottlesPerUnit", { n: r.attrs.bottlesPerUnit ?? 0 })}</p>} />
              ))}
            </div>
          </div>
        ))}
        {quote.racks.length > 0 && (
          <p className="text-xs text-muted">{quote.racks.map((w) => `${t(`wall.${w.wall}`)}: ${w.across}×${w.high}`).join(" · ")}</p>
        )}
      </Section>

      <Section title={t("door")}>
        <div className={grid}>
          {of("door").map((d) => (
            <Card key={d.id} item={d} locale={locale} on={sel.doorId === d.id} onClick={() => save({ doorId: d.id })}
              extra={d.attrs.climateReady ? <p className="mt-0.5 flex items-center gap-1 text-[11px] text-sky-700"><Snowflake className="size-3" />{t("climateReady")}</p> : climate ? <p className="mt-0.5 text-[11px] text-amber-700">{t("notClimate")}</p> : null} />
          ))}
          <NoneCard on={!sel.doorId} onClick={() => save({ doorId: null })} label={t("none")} />
        </div>
      </Section>

      <Section title={t("display")}>
        {climate ? <p className="text-sm text-muted">{t("thermometerWithCooling")}</p> : (
          <div className={grid}>
            {of("display").map((d) => <Card key={d.id} item={d} locale={locale} on={sel.displayId === d.id} onClick={() => save({ displayId: d.id })} />)}
            <NoneCard on={!sel.displayId} onClick={() => save({ displayId: null })} label={t("none")} />
          </div>
        )}
      </Section>

      <Section title={t("lighting")}>
        <p className="text-xs text-muted">{t("lightHelp")}</p>
        <div className="flex flex-wrap gap-1.5">
          {LIGHT_COLORS.map((l) => (
            <button key={l} type="button" onClick={() => save({ lightColor: l, lightingId: sel.lightingId ?? of("lighting")[0]?.id ?? null })}
              className={cn("chip px-3 py-1.5 text-sm", (sel.lightColor ?? "warm") === l && "chip-on")}>
              <span className={cn("size-3 rounded-full", l === "warm" ? "bg-amber-300" : l === "neutral" ? "bg-yellow-50 ring-1 ring-line" : "bg-sky-100 ring-1 ring-line")} />{t(`lightColor.${l}`)}
            </button>
          ))}
        </div>
      </Section>

      <Section title={t("floor")}>
        <div className="grid grid-cols-3 gap-2.5">
          {(["none", "flat", "elevated"] as const).map((f) => {
            const it = f === "flat" ? addonsByCode("floor_flat") : f === "elevated" ? addonsByCode("floor_elevated") : null;
            if (f !== "none" && !it) return null;
            const on = (sel.floor ?? "none") === f;
            return (
              <button key={f} type="button" onClick={() => save({ floor: f })} className={cn("card p-3 text-left", on && "border-wine-600 ring-2 ring-wine-100")}>
                <p className="text-sm font-semibold">{t(`floorOpt.${f}`)}</p>
                {it && <p className="text-xs text-muted">{priceLabel(it, locale, t)}{it.attrs.platformHeightIn ? ` · ${it.attrs.platformHeightIn} in` : ""}</p>}
              </button>
            );
          })}
        </div>
      </Section>

      {climate && (
        <Section title={t("cooling")}>
          <div className={grid}>
            <button type="button" onClick={() => save({ coolingId: null })} className={cn("card p-3 text-left", !sel.coolingId && "border-wine-600 ring-2 ring-wine-100")}>
              <p className="text-sm font-semibold">{t("coolingAuto")}</p>
              <p className="text-xs text-muted">{!sel.coolingId && coolingLine ? `${coolingLine.name} · ${quote.volumeCuFt} cu ft` : t("coolingAutoHelp")}</p>
            </button>
            {of("cooling").map((c) => <Card key={c.id} item={c} locale={locale} on={sel.coolingId === c.id} onClick={() => save({ coolingId: c.id })}
              extra={<p className="text-[11px] text-muted">{t("upTo", { n: c.attrs.maxCuFt ?? 0 })}</p>} />)}
          </div>
        </Section>
      )}

      {extraAddons.length > 0 && (
        <Section title={t("addons")}>
          <div className="card divide-y divide-line">
            {extraAddons.map((a) => {
              const q = addonQty(a.id);
              const on = q != null;
              return (
                <div key={a.id} className="flex items-center gap-3 p-3">
                  <input type="checkbox" checked={on} onChange={() => toggleAddon(a)} className="size-5 accent-wine-600" id={`a${a.id}`} />
                  <label htmlFor={`a${a.id}`} className="flex-1 text-sm"><span className="font-medium">{a.name}</span><br /><span className="text-xs text-muted">{priceLabel(a, locale, t)}</span></label>
                  {on && a.attrs.basis !== "flat" && (
                    <input type="number" min={0} step={a.attrs.basis === "hour" ? 0.5 : 1} defaultValue={q} onBlur={(e) => setQty(a.id, Number(e.target.value) || 0)}
                      className="input w-24 py-1.5 text-right" aria-label={t("qty")} />
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted">{t("autoAddNote")}</p>
        </Section>
      )}
    </div>
  );
}

function WoodWhere({ sel, id }: { sel: Selections; id: number }) {
  const t = useTranslations("options");
  const where = [sel.woodSidesId === id && t("surface.woodSidesId"), sel.woodBackId === id && t("surface.woodBackId"), sel.woodCeilingId === id && t("surface.woodCeilingId")].filter(Boolean);
  if (!where.length || where.length === 3) return null;
  return <p className="mt-0.5 text-[11px] text-wine-600">{where.join(", ")}</p>;
}
