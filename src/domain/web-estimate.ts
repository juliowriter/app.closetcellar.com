/** Self-service estimate (/start): the choices a client makes before giving their contact details. */
import { z } from "zod";
import type { Measurements, PricingSettings, Selections, PriceItem, CatalogType } from "./types";
import { CELLAR_TYPES, LIGHT_COLORS } from "./types";
import { typeMeasurements } from "./pricing";

const dim = (min: number, max: number) => z.coerce.number().min(min).max(max);

export const webStateSchema = z.object({
  lang: z.enum(["en", "pt", "es"]),
  location: z.enum(["kitchen", "hallway", "pantry", "under_stairs", "foyer", "dining", "game_room", "other"]),
  mode: z.enum(["preset", "measured"]),
  type: z.enum(CELLAR_TYPES).nullable().optional(),
  dims: z.object({
    widthIn: dim(12, 600), depthIn: dim(12, 240), heightIn: dim(36, 240),
    doorWidthIn: dim(12, 120).optional(), doorHeightIn: dim(36, 120).optional(),
  }).partial().optional(),
  packageId: z.number().int().positive(),
  woodId: z.number().int().positive().nullable().optional(),
  rackId: z.number().int().positive().nullable().optional(),
  doorId: z.number().int().positive().nullable().optional(),
  displayId: z.number().int().positive().nullable().optional(),
  lightColor: z.enum(LIGHT_COLORS).optional(),
  floor: z.enum(["none", "flat", "elevated"]).optional(),
});
export type WebState = z.infer<typeof webStateSchema>;

/** Measurements from the client's answer: the cellar type's standard size, or their own numbers. */
export function webMeasurements(s: WebState, pricing: PricingSettings): Measurements | null {
  if (!s.type) return null;
  if (s.mode === "preset") return typeMeasurements(s.type, pricing);
  const d = s.dims ?? {};
  if (!d.widthIn || !d.depthIn || !d.heightIn) return null;
  return typeMeasurements(s.type, pricing, { widthIn: d.widthIn, depthIn: d.depthIn, heightIn: d.heightIn, doorWidthIn: d.doorWidthIn, doorHeightIn: d.doorHeightIn }, false);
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
  sel.lightColor = s.lightColor ?? "warm"; // LED strips from the package; only the color is chosen
  if (climate) sel.displayId = null;
  else if (s.displayId === null) sel.displayId = null;
  else { const disp = ok(s.displayId, "display"); if (disp) sel.displayId = disp; }
  if (s.floor) sel.floor = s.floor;
  return sel;
}
