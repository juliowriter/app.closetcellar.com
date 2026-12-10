export type Lang = "en" | "pt" | "es";
export type CatalogType = "wood" | "rack" | "display" | "door" | "lighting" | "cooling" | "addon";

export type RackType = "peg" | "wire" | "label_forward" | "back_shelf";
export type AddonBasis = "flat" | "sqft" | "hour";
/** Add-ons the engine treats specially. Anything else is a plain add-on. */
export type AddonCode = "floor_flat" | "floor_elevated" | "insulation" | "electrician" | "shelf_removal" | "trip_fee" | "";

export interface CatalogAttrs {
  // wood
  colorFamily?: string;
  supplier?: string;
  sku?: string;
  /** Product page on the supplier's website. */
  productUrl?: string;
  // rack
  rackType?: RackType;
  finish?: string;
  bottlesPerUnit?: number;
  unitWidthIn?: number;
  unitHeightIn?: number;
  depthIn?: number;
  // display (thermometer: all show temperature + humidity and run on battery)
  caseColor?: string;
  shape?: "square" | "rectangular" | "round";
  // door
  doorType?: "glass" | "insulated_glass" | "sealed";
  frameColor?: string;
  handle?: string;
  sizes?: string;
  climateReady?: boolean;
  // lighting
  lightType?: "led_strip" | "puck" | "motion";
  // cooling
  maxCuFt?: number;
  needsElectrician?: boolean;
  // addon
  basis?: AddonBasis;
  code?: AddonCode;
  platformHeightIn?: number;
  /** Default quantity (hours, units) when picked. */
  defaultQty?: number;
}

/** Purchasing details only the admin sees; stripped before catalog data reaches sellers' or clients' browsers. */
export const ADMIN_ONLY_ATTRS = ["supplier", "sku", "productUrl"] as const;

export function publicAttrs(a: CatalogAttrs): CatalogAttrs {
  const out = { ...a };
  for (const k of ADMIN_ONLY_ATTRS) delete out[k];
  return out;
}

/** The fields of a catalog item the pricing engine needs. */
export interface PriceItem {
  id: number;
  type: CatalogType;
  name: string;
  price: number;
  cost: number | null;
  attrs: CatalogAttrs;
  renderDescription: string;
  images?: string[];
}

export interface Measurements {
  widthIn?: number;
  depthIn?: number;
  heightIn?: number;
  doorWidthIn?: number;
  doorHeightIn?: number;
  /** Under-stairs: height at the low side. */
  lowSideHeightIn?: number;
  outletNearby?: boolean;
  shelvingToRemove?: boolean;
  floorType?: string;
  notes?: string;
  /** Standard size the client or seller picked instead of measuring. */
  sizePreset?: SizePreset;
  /** 2 = double doors (door priced ×2). */
  doorCount?: 1 | 2;
  /** True when the dimensions come from a size preset, not a measurement. */
  estimated?: boolean;
}

export const SIZE_PRESETS = ["xs", "s", "regular", "m", "l", "xl"] as const;
export type SizePreset = (typeof SIZE_PRESETS)[number];

export interface SizePresetDims { widthIn: number; depthIn: number; heightIn: number; doorWidthIn: number; doorHeightIn: number; doorCount: 1 | 2 }

export interface EstimateAck { at: string; ip: string; userAgent: string; termsVersion: string; lang: string }

export type RackLayout = "sides" | "sides_back";
export type FloorChoice = "none" | "flat" | "elevated";

export interface Selections {
  woodSidesId?: number | null;
  woodBackId?: number | null;
  woodCeilingId?: number | null;
  rackId?: number | null;
  rackLayout?: RackLayout;
  displayId?: number | null;
  doorId?: number | null;
  lightingId?: number | null;
  /** null/undefined = pick automatically from closet volume. */
  coolingId?: number | null;
  floor?: FloorChoice;
  addons?: { id: number; qty: number }[];
}

export interface PackageDefaults {
  selections: Selections;
  /** Add-on codes always included (e.g. insulation for climate). */
  includeCodes?: AddonCode[];
}

export interface PackageInfo {
  id: number;
  code: string;
  name: string;
  climate: boolean;
  minPrice: number;
}

export type RoundingRule = "none" | "nearest_1" | "nearest_10" | "nearest_50" | "nearest_100" | "up_99";

export interface PricingSettings {
  wastePct: number;
  markupPct: number;
  roundingRule: RoundingRule;
  tripFee: number;
  depositPct: number;
  maxDiscountPct: number;
  quoteValidityDays: number;
  /** Space kept free at the bottom/top of a wall that racks can't use. */
  rackVerticalClearanceIn: number;
  /** Space kept free at each end of a wall (door frame, corners). */
  rackWallClearanceIn: number;
  /** Dimensions used when a size preset is picked instead of measuring. */
  sizePresets: Record<SizePreset, SizePresetDims>;
}

export type LineKind = "laminate" | "rack" | "door" | "display" | "lighting" | "cooling" | "insulation" | "floor" | "addon" | "trip_fee";

export interface QuoteLine {
  kind: LineKind;
  itemId: number | null;
  name: string;
  /** e.g. "86.4 sq ft", "12 units", "1" */
  qty: number;
  unit: "sqft" | "unit" | "hour" | "flat";
  /** Catalog price per unit (before markup). */
  unitPrice: number;
  /** Line price shown to seller/client (after markup). */
  price: number;
  /** Our cost (admin only). null when the catalog item has no cost. */
  cost: number | null;
  detail?: string;
}

export interface WallRacks {
  wall: "left" | "right" | "back";
  usableLengthIn: number;
  usableHeightIn: number;
  across: number;
  high: number;
  units: number;
}

export interface QuoteResult {
  lines: QuoteLine[];
  areas: { sidesSqft: number; backSqft: number; ceilingSqft: number; cladSqft: number; floorSqft: number; insulationSqft: number };
  effectiveHeightIn: number;
  volumeCuFt: number;
  racks: WallRacks[];
  rackUnits: number;
  bottles: number;
  subtotal: number;
  discountPct: number;
  discount: number;
  tax: number;
  rounding: number;
  minimumAdjustment: number;
  total: number;
  deposit: number;
  depositPct: number;
  totalCost: number | null;
  margin: number | null;
  warnings: string[];
}

export interface PriceSnapshot {
  items: PriceItem[];
  settings: PricingSettings;
  package: PackageInfo | null;
  measurements: Measurements;
  selections: Selections;
  discountPct: number;
}

export interface RefTags {
  location?: string;
  woodId?: number | null;
  rackFinish?: string;
  packageCode?: string;
  label?: string;
  /** Can be used as the base image for renderings when a project has no photo. */
  template?: boolean;
  size?: SizePreset;
}
