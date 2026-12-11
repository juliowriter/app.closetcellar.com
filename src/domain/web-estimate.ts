/** Self-service estimate (/start): the choices a client makes before giving their contact details. */
import { z } from "zod";
import type { AddonCode, CellarType, DoorHeight, Measurements, PackageInfo, PricingSettings, Selections, PriceItem, CatalogType } from "./types";
import { CELLAR_TYPES, LIGHT_COLORS } from "./types";
import { doorFitsHeight, matchDoor, priceQuote, typeMeasurements } from "./pricing";

export const webStateSchema = z.object({
  lang: z.enum(["en", "pt", "es"]),
  location: z.enum(["kitchen", "hallway", "pantry", "under_stairs", "foyer", "dining", "game_room", "other"]),
  type: z.enum(CELLAR_TYPES).nullable().optional(),
  /** 80 (standard) or 96 (high ceiling); the cellar height follows. */
  doorHeightIn: z.union([z.literal(80), z.literal(96)]).optional(),
  packageId: z.number().int().positive(),
  woodId: z.number().int().positive().nullable().optional(),
  rackId: z.number().int().positive().nullable().optional(),
  doorId: z.number().int().positive().nullable().optional(),
  displayId: z.number().int().positive().nullable().optional(),
  lightColor: z.enum(LIGHT_COLORS).optional(),
  floor: z.enum(["none", "flat", "elevated"]).optional(),
});
export type WebState = z.infer<typeof webStateSchema>;

/** Measurements from the client's answer: the cellar type's standard footprint and the door height they picked. */
export function webMeasurements(s: WebState, pricing: PricingSettings): Measurements | null {
  if (!s.type) return null;
  return typeMeasurements(s.type, pricing, {}, true, s.doorHeightIn ?? 80);
}

/**
 * Package defaults + the client's picks (racks follow the cellar type). A pick is used only if it is an active item of the right type
 * (and, on Climate, a climate-ready door); otherwise the package default stays. No thermometer on Climate.
 */
export function webSelections(s: WebState, defaults: Selections, active: PriceItem[], climate: boolean): Selections {
  const ok = (id: number | null | undefined, type: CatalogType) => {
    const it = id ? active.find((i) => i.id === id && i.type === type) : undefined;
    if (!it) return undefined;
    if (type === "door" && climate && !it.attrs.climateReady) return undefined;
    return it.id;
  };
  const wood = ok(s.woodId, "wood");
  const sel: Selections = {
    floor: "none", ...defaults,
    ...(wood ? { woodSidesId: wood, woodBackId: wood, woodCeilingId: wood } : {}),
  };
  const rack = ok(s.rackId, "rack"); if (rack) sel.rackId = rack;
  const door = ok(s.doorId, "door"); if (door) sel.doorId = door;
  // The door for the chosen door height (e.g. the 96" version of the same door).
  sel.doorId = matchDoor(sel.doorId, active.filter((i) => i.type === "door" && (!climate || i.attrs.climateReady)), s.doorHeightIn ?? 80) ?? sel.doorId;
  sel.lightColor = s.lightColor ?? "warm"; // LED strips from the package; only the color is chosen
  if (climate) sel.displayId = null;
  else if (s.displayId === null) sel.displayId = null;
  else { const disp = ok(s.displayId, "display"); if (disp) sel.displayId = disp; }
  if (s.floor) sel.floor = s.floor;
  return sel;
}

/** Key for a size choice on /start: cellar type + door height. */
export const sizeKey = (type: CellarType, doorHeightIn: DoorHeight) => `${type}-${doorHeightIn}`;

/**
 * The lowest total a client can reach on /start for one package and size: the cheapest wood and door
 * (doors that fit the package), no thermometer, and the cheapest rack that fits (racks fit differently, so each is priced).
 * Uses the same selections and engine as the real estimate, so "From $X" is never above what they can get.
 */
export function webFromPrice(o: {
  type: CellarType; doorHeightIn: DoorHeight; pricing: PricingSettings; active: PriceItem[];
  pkg: PackageInfo & { includeCodes?: AddonCode[] }; defaults: Selections;
}): number | null {
  const m = typeMeasurements(o.type, o.pricing, {}, true, o.doorHeightIn);
  const of = (t: CatalogType) => o.active.filter((i) => i.type === t);
  const cheapest = (list: PriceItem[], extra: (i: PriceItem) => number = () => 0) =>
    [...list].sort((a, b) => a.price + extra(a) - (b.price + extra(b)))[0];
  const wood = cheapest(of("wood"));
  const sidePanel = m.sidePanel ? (i: PriceItem) => Number(i.attrs.sidePanelPrice ?? 0) : undefined;
  const door = cheapest(of("door").filter((d) => (!o.pkg.climate || d.attrs.climateReady) && doorFitsHeight(d, o.doorHeightIn)), sidePanel);
  const racks = of("rack");
  // Racks that don't fit this cellar price at $0, so they only count when no rack fits.
  let best: number | null = null, bestNoFit: number | null = null;
  for (const rack of racks.length ? racks : [undefined]) {
    const state = { lang: "en", location: "other", type: o.type, doorHeightIn: o.doorHeightIn, packageId: o.pkg.id, woodId: wood?.id, rackId: rack?.id, doorId: door?.id, displayId: null } as WebState;
    const selections = webSelections(state, o.defaults, o.active, o.pkg.climate);
    const q = priceQuote({ measurements: m, selections, items: o.active, pkg: o.pkg, settings: o.pricing });
    if (rack && q.warnings.includes("no_rack_fit")) { if (bestNoFit === null || q.total < bestNoFit) bestNoFit = q.total; continue; }
    if (best === null || q.total < best) best = q.total;
  }
  return best ?? bestNoFit;
}
