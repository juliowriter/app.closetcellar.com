/**
 * Quote pricing engine. Pure: same inputs → same quote. Spec: docs/app-spec.md "Pricing engine".
 * All measurements in inches; areas in sq ft; money in USD.
 */
import type {
  AddonCode, DoorHeight, Measurements, CellarType, PackageInfo, RackLayout, PriceItem, PricingSettings, QuoteLine, QuoteResult, RoundingRule, Selections, WallRacks,
} from "./types";

export const DEFAULT_PRICING: PricingSettings = {
  wastePct: 12,
  markupPct: 0,
  roundingRule: "nearest_10",
  tripFee: 0,
  depositPct: 50,
  maxDiscountPct: 10,
  quoteValidityDays: 30,
  rackVerticalClearanceIn: 6,
  rackWallClearanceIn: 2,
  // Placeholders; editable in Admin → Pricing.
  cellarTypes: {
    small: { widthIn: 30, depthIn: 30, doorWidthIn: 24 },
    regular: { widthIn: 48, depthIn: 30, doorWidthIn: 30 },
    wide: { widthIn: 72, depthIn: 36, doorWidthIn: 30, panelWidthIn: 30 },
    ultrawide: { widthIn: 96, depthIn: 36, doorWidthIn: 30 },
  },
  ceilingAboveDoorIn: 20,
};

/** Doors per cellar type: ultra-wide has 2 doors, wide has 1 door + a fixed side panel. */
export function doorSetup(type: CellarType): { doors: 1 | 2; sidePanel: boolean } {
  return { doors: type === "ultrawide" ? 2 : 1, sidePanel: type === "wide" };
}

/** Rack walls per cellar type. */
export function rackLayoutFor(type: CellarType): RackLayout {
  return type === "small" ? "right_back" : type === "regular" ? "sides" : "sides_back";
}

/** Door height in inches: 80 (standard) or 96 (high ceiling); anything else → 80. */
export const doorHeightOf = (v: unknown): DoorHeight => (Number(v) === 96 ? 96 : 80);

/**
 * Fill in a type's door setup and height: the cellar is `door height + ceilingAboveDoorIn` tall.
 * `standard` = the type's standard footprint (marked estimated); otherwise the given width/depth/door width,
 * a missing door width falling back to the type's.
 */
export function typeMeasurements(type: CellarType, s: PricingSettings, base: Measurements = {}, standard = true, doorHeightIn: DoorHeight = 80): Measurements {
  const d = (s.cellarTypes ?? DEFAULT_PRICING.cellarTypes)[type] ?? DEFAULT_PRICING.cellarTypes[type];
  const above = Number.isFinite(s.ceilingAboveDoorIn) && s.ceilingAboveDoorIn >= 0 ? s.ceilingAboveDoorIn : DEFAULT_PRICING.ceilingAboveDoorIn;
  const { doors, sidePanel } = doorSetup(type);
  const fixed = {
    cellarType: type, doorCount: doors, sidePanel, ...(sidePanel ? { panelWidthIn: d.panelWidthIn ?? 30 } : {}),
    doorHeightIn, heightIn: doorHeightIn + above,
  };
  const given = Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined && v !== null)) as Measurements;
  const { lowSideHeightIn: _low, estimated: _e, panelWidthIn: _p, widthIn: _w, depthIn: _d, doorWidthIn: _dw, heightIn: _h, doorHeightIn: _dh, ...site } = given;
  void _low; void _e; void _p; void _w; void _d; void _dw; void _h; void _dh;
  if (standard) return { ...site, widthIn: d.widthIn, depthIn: d.depthIn, doorWidthIn: d.doorWidthIn, ...fixed, estimated: true };
  return { doorWidthIn: d.doorWidthIn, ...given, ...fixed, estimated: undefined };
}

/** Rack layout for a project: from its type; older projects keep the stored choice. */
export const effectiveLayout = (m: Measurements, sel: Selections): RackLayout => (m.cellarType ? rackLayoutFor(m.cellarType) : sel.rackLayout ?? "sides");

/** Cellar type for older projects without one (render references only). */
export function inferCellarType(m: Measurements): CellarType {
  if (m.cellarType) return m.cellarType;
  if (m.doorCount === 2) return "ultrawide";
  const w = pos(m.widthIn);
  return w && w < 40 ? "small" : w && w < 64 ? "regular" : w ? "wide" : "regular";
}

/** Number of doors (1 unless double doors). */
export const doorCount = (m: Measurements): 1 | 2 => (m.doorCount === 2 ? 2 : 1);

export interface PricingInput {
  measurements: Measurements;
  selections: Selections;
  items: PriceItem[];
  pkg: (PackageInfo & { includeCodes?: AddonCode[] }) | null;
  settings: PricingSettings;
  discountPct?: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const sqft = (a: number, b: number) => (a * b) / 144;
const pos = (n: number | undefined | null) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

export function applyRounding(x: number, rule: RoundingRule): number {
  switch (rule) {
    case "nearest_1": return Math.round(x);
    case "nearest_10": return Math.round(x / 10) * 10;
    case "nearest_50": return Math.round(x / 50) * 50;
    case "nearest_100": return Math.round(x / 100) * 100;
    case "up_99": return x <= 0 ? 0 : Math.ceil((x + 1) / 100) * 100 - 1;
    default: return r2(x);
  }
}

/** Sloped (under-stairs) closets use the average of the tall and low side. */
export function effectiveHeight(m: Measurements): number {
  const h = pos(m.heightIn);
  const low = pos(m.lowSideHeightIn);
  return low && low < h ? (h + low) / 2 : h;
}

export function closetAreas(m: Measurements) {
  const w = pos(m.widthIn), d = pos(m.depthIn), h = effectiveHeight(m);
  const sidesSqft = 2 * sqft(d, h);
  const backSqft = sqft(w, h);
  const ceilingSqft = sqft(w, d);
  // Each door leaf is doorWidthIn wide; double doors open twice that; a fixed side panel is glass too.
  const panel = m.sidePanel ? sqft(pos(m.panelWidthIn), pos(m.doorHeightIn)) : 0;
  const doorWall = Math.max(0, sqft(w, h) - doorCount(m) * sqft(pos(m.doorWidthIn), pos(m.doorHeightIn)) - panel);
  return {
    sidesSqft: r2(sidesSqft),
    backSqft: r2(backSqft),
    ceilingSqft: r2(ceilingSqft),
    cladSqft: r2(sidesSqft + backSqft + ceilingSqft),
    floorSqft: r2(ceilingSqft),
    /** Insulation covers every wall (door wall minus the opening) and the ceiling. */
    insulationSqft: r2(sidesSqft + backSqft + ceilingSqft + doorWall),
  };
}

export function closetVolumeCuFt(m: Measurements): number {
  return r2((pos(m.widthIn) * pos(m.depthIn) * effectiveHeight(m)) / 1728);
}

/** How many rack units fit on each racked wall. */
export function fitRacks(m: Measurements, rack: PriceItem, layout: RackLayout, s: PricingSettings): WallRacks[] {
  const w = pos(m.widthIn), d = pos(m.depthIn), h = effectiveHeight(m);
  const uw = pos(rack.attrs.unitWidthIn), uh = pos(rack.attrs.unitHeightIn), rd = pos(rack.attrs.depthIn);
  if (!w || !d || !h || !uw) return [];
  const clear = pos(s.rackWallClearanceIn);
  const usableH = Math.max(0, h - pos(s.rackVerticalClearanceIn));
  const high = uh ? Math.floor(usableH / uh) : usableH > 0 ? 1 : 0;
  const withBack = layout !== "sides";
  const sideLen = Math.max(0, d - clear - (withBack ? Math.max(rd, clear) : clear));
  const sides = layout === "right_back" ? (["right"] as const) : (["left", "right"] as const);
  const walls: WallRacks[] = sides.map((wall) => {
    const across = Math.floor(sideLen / uw);
    return { wall, usableLengthIn: r2(sideLen), usableHeightIn: r2(usableH), across, high, units: across * high };
  });
  if (withBack) {
    // Corners with a side rack lose the rack depth; a bare corner only the clearance.
    const backLen = Math.max(0, w - Math.max(rd, clear) - (layout === "right_back" ? clear : Math.max(rd, clear)));
    const across = Math.floor(backLen / uw);
    walls.push({ wall: "back", usableLengthIn: r2(backLen), usableHeightIn: r2(usableH), across, high, units: across * high });
  }
  return walls;
}

/** Smallest cooling unit rated for the volume; null if none is big enough. */
export function pickCoolingUnit(units: PriceItem[], volumeCuFt: number): PriceItem | null {
  const fit = units.filter((u) => u.type === "cooling" && pos(u.attrs.maxCuFt) >= volumeCuFt)
    .sort((a, b) => pos(a.attrs.maxCuFt) - pos(b.attrs.maxCuFt) || a.price - b.price);
  return fit[0] ?? null;
}

export function priceQuote(input: PricingInput): QuoteResult {
  const { measurements: m, selections: sel, pkg, settings: s } = input;
  const byId = new Map(input.items.map((i) => [i.id, i]));
  const get = (id: number | null | undefined) => (id ? byId.get(id) ?? null : null);
  const addonByCode = (code: AddonCode) => input.items.find((i) => i.type === "addon" && i.attrs.code === code) ?? null;
  const markup = 1 + pos(s.markupPct) / 100;
  const lines: QuoteLine[] = [];
  const warnings: string[] = [];

  const add = (kind: QuoteLine["kind"], item: PriceItem | null, qty: number, unit: QuoteLine["unit"], detail?: string, name?: string, unitPriceOverride?: number) => {
    if (qty <= 0) return;
    const unitPrice = unitPriceOverride ?? item?.price ?? 0;
    lines.push({
      kind, itemId: item?.id ?? null, name: name ?? item?.name ?? kind, qty: r2(qty), unit, unitPrice,
      price: r2(qty * unitPrice * markup),
      cost: item && item.cost != null ? r2(qty * item.cost) : unitPriceOverride != null && !item ? 0 : null,
      detail,
    });
  };

  const hasDims = pos(m.widthIn) > 0 && pos(m.depthIn) > 0 && pos(m.heightIn) > 0;
  if (!hasDims) warnings.push("missing_measurements");
  const areas = closetAreas(m);
  const effH = r2(effectiveHeight(m));
  const volume = closetVolumeCuFt(m);
  const waste = 1 + pos(s.wastePct) / 100;

  // 1. Laminate: one line per wood, door wall not clad.
  const surfaces: [number | null | undefined, number][] = [
    [sel.woodSidesId, areas.sidesSqft], [sel.woodBackId, areas.backSqft], [sel.woodCeilingId, areas.ceilingSqft],
  ];
  const woodArea = new Map<number, number>();
  for (const [id, area] of surfaces) {
    const wood = get(id);
    if (wood && area > 0) woodArea.set(wood.id, (woodArea.get(wood.id) ?? 0) + area);
  }
  for (const [id, area] of woodArea) {
    add("laminate", byId.get(id)!, area * waste, "sqft", `${r2(area)} sq ft + ${pos(s.wastePct)}% waste`);
  }

  // 2. Racks
  let racks: WallRacks[] = [];
  let rackUnits = 0, bottles = 0;
  const rack = get(sel.rackId);
  if (rack && hasDims) {
    racks = fitRacks(m, rack, effectiveLayout(m, sel), s);
    rackUnits = racks.reduce((n, w) => n + w.units, 0);
    bottles = rackUnits * pos(rack.attrs.bottlesPerUnit);
    if (rackUnits === 0) warnings.push("no_rack_fit");
    const walkway = pos(m.widthIn) - (effectiveLayout(m, sel) === "right_back" ? 1 : 2) * pos(rack.attrs.depthIn);
    if (walkway < 0) warnings.push("too_narrow");
    add("rack", rack, rackUnits, "unit", racks.map((w) => `${w.wall}: ${w.across}×${w.high}`).join(" · "));
  }

  // 3. Fixed items
  const door = get(sel.doorId);
  if (door) {
    const n = doorCount(m);
    add("door", door, n, "unit", n === 2 ? "double" : undefined);
    if (m.sidePanel) {
      // Wide cellars: fixed glass panel matching the door, priced per door in the catalog.
      const pp = pos(door.attrs.sidePanelPrice), pc = door.attrs.sidePanelCost;
      if (!pp) warnings.push("side_panel_price_missing");
      lines.push({
        kind: "door", itemId: door.id, name: door.name, qty: 1, unit: "unit", unitPrice: pp, price: r2(pp * markup),
        cost: typeof pc === "number" && pc >= 0 ? r2(pc) : null, detail: "side_panel",
      });
    }
    if (pkg?.climate && !door.attrs.climateReady) warnings.push("door_not_climate");
    if (!doorFitsHeight(door, m.doorHeightIn)) warnings.push("door_height_mismatch");
  }
  // Climate cellars get a thermometer with the cooling system: no separate one.
  const display = pkg?.climate ? undefined : get(sel.displayId);
  if (display) add("display", display, 1, "unit");
  const lighting = get(sel.lightingId);
  if (lighting) add("lighting", lighting, 1, "unit");

  // 4. Climate
  let needsElectrician = false;
  if (pkg?.climate) {
    let unit = get(sel.coolingId);
    if (!unit && hasDims) {
      unit = pickCoolingUnit(input.items, volume);
      if (!unit) {
        warnings.push("no_cooling_unit");
        unit = input.items.filter((i) => i.type === "cooling").sort((a, b) => pos(b.attrs.maxCuFt) - pos(a.attrs.maxCuFt))[0] ?? null;
      }
    } else if (unit && pos(unit.attrs.maxCuFt) < volume) {
      warnings.push("cooling_undersized");
    }
    if (unit) {
      add("cooling", unit, 1, "unit", `${volume} cu ft`);
      needsElectrician = !!unit.attrs.needsElectrician;
    }
    const ins = addonByCode("insulation");
    if (ins && hasDims) add("insulation", ins, areas.insulationSqft, "sqft", `${areas.insulationSqft} sq ft`);
  }

  // 5. Add-ons and services
  const floorItem = sel.floor === "flat" ? addonByCode("floor_flat") : sel.floor === "elevated" ? addonByCode("floor_elevated") : null;
  if (floorItem && areas.floorSqft > 0) add("floor", floorItem, areas.floorSqft, "sqft", `${areas.floorSqft} sq ft`);

  const chosen = [...(sel.addons ?? [])];
  const autoAdd = (code: AddonCode) => {
    const it = addonByCode(code);
    if (it && !chosen.some((a) => a.id === it.id)) chosen.push({ id: it.id, qty: pos(it.attrs.defaultQty) || 1 });
  };
  if (needsElectrician) autoAdd("electrician");
  if (m.shelvingToRemove) autoAdd("shelf_removal");
  for (const code of pkg?.includeCodes ?? []) if (code !== "insulation") autoAdd(code);

  for (const a of chosen) {
    const it = get(a.id);
    if (!it || it.type !== "addon") continue;
    const code = it.attrs.code ?? "";
    if (code === "insulation" || code === "floor_flat" || code === "floor_elevated" || code === "trip_fee") continue;
    const basis = it.attrs.basis ?? "flat";
    if (basis === "sqft") add("addon", it, pos(a.qty) || areas.floorSqft, "sqft");
    else if (basis === "hour") add("addon", it, pos(a.qty) || pos(it.attrs.defaultQty) || 1, "hour");
    else add("addon", it, pos(a.qty) || 1, "flat");
  }

  if (pos(s.tripFee) > 0) {
    const trip = addonByCode("trip_fee");
    add("trip_fee", trip, 1, "flat", undefined, trip?.name ?? "Trip fee", pos(s.tripFee));
  }

  // 6. Totals: subtotal (markup already in lines) → discount → tax → rounding → package minimum
  const subtotal = r2(lines.reduce((n, l) => n + l.price, 0));
  let discountPct = pos(input.discountPct);
  if (discountPct > pos(s.maxDiscountPct)) { discountPct = pos(s.maxDiscountPct); warnings.push("discount_capped"); }
  const discount = r2(subtotal * discountPct / 100);
  const tax = 0; // No sales tax in v1.
  const beforeRound = subtotal - discount + tax;
  const rounded = applyRounding(beforeRound, s.roundingRule);
  const rounding = r2(rounded - beforeRound);
  const min = pos(pkg?.minPrice);
  const minimumAdjustment = rounded < min ? r2(min - rounded) : 0;
  const total = r2(rounded + minimumAdjustment);

  const missingCost = lines.some((l) => l.cost == null);
  if (missingCost) warnings.push("cost_missing");
  const totalCost = r2(lines.reduce((n, l) => n + (l.cost ?? 0), 0));

  return {
    lines, areas, effectiveHeightIn: effH, volumeCuFt: volume, racks, rackUnits, bottles,
    subtotal, discountPct, discount, tax, rounding, minimumAdjustment, total,
    deposit: r2(total * pos(s.depositPct) / 100), depositPct: pos(s.depositPct),
    totalCost, margin: r2(total - totalCost), warnings,
  };
}

/** What sellers and clients may see: no cost or margin. */
export function publicQuote(q: QuoteResult): QuoteResult {
  return { ...q, lines: q.lines.map((l) => ({ ...l, cost: null })), totalCost: null, margin: null, warnings: q.warnings.filter((w) => w !== "cost_missing") };
}

/** Does this door suit the cellar's door height? Doors without a height suit any. */
export const doorFitsHeight = (d: PriceItem, h?: number | null) => !h || !d.attrs.doorHeightIn || Number(d.attrs.doorHeightIn) === h;

/** Name without a height mark (`Glass door - white frame 96"` → `glass door - white frame`). */
const doorBase = (name: string) => name.toLowerCase().replace(/\s*\d{2,3}\s*(["”″]|-?\s*in(ch(es)?)?\b)/g, "").trim();

/**
 * The door to use for a door height: the chosen door if it suits; else its version for that height
 * (same name without the height mark); else the cheapest door that suits. `doors` = the doors allowed here.
 */
export function matchDoor(doorId: number | null | undefined, doors: PriceItem[], h?: number | null): number | null | undefined {
  const chosen = doorId ? doors.find((d) => d.id === doorId) : undefined;
  if (!doorId || !h || (chosen && doorFitsHeight(chosen, h))) return doorId;
  const fits = doors.filter((d) => d.type === "door" && doorFitsHeight(d, h)).sort((a, b) => a.price - b.price);
  if (!fits.length) return doorId;
  const sibling = chosen ? fits.find((d) => doorBase(d.name) === doorBase(chosen.name)) : undefined;
  return (sibling ?? fits[0]).id;
}
