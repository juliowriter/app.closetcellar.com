import { describe, expect, it } from "vitest";
import { applyRounding, closetAreas, closetVolumeCuFt, effectiveHeight, fitRacks, pickCoolingUnit, priceQuote, publicQuote, DEFAULT_PRICING } from "@/domain/pricing";
import type { PriceItem, PricingSettings } from "@/domain/types";

const S: PricingSettings = { ...DEFAULT_PRICING, wastePct: 10, markupPct: 0, roundingRule: "none", tripFee: 0, maxDiscountPct: 10 };
const item = (p: Partial<PriceItem> & Pick<PriceItem, "id" | "type">): PriceItem => ({ name: `item${p.id}`, price: 0, cost: null, attrs: {}, renderDescription: "", ...p });

const oak = item({ id: 1, type: "wood", price: 20, cost: 8 });
const walnut = item({ id: 2, type: "wood", price: 30, cost: 12 });
const peg = item({ id: 10, type: "rack", price: 100, cost: 40, attrs: { unitWidthIn: 12, unitHeightIn: 30, depthIn: 6, bottlesPerUnit: 9 } });
const door = item({ id: 20, type: "door", price: 900, cost: 400, attrs: { climateReady: false } });
const climDoor = item({ id: 21, type: "door", price: 1500, cost: 700, attrs: { climateReady: true } });
const display = item({ id: 30, type: "display", price: 150, cost: 50 });
const light = item({ id: 40, type: "lighting", price: 120, cost: 40 });
const coolS = item({ id: 50, type: "cooling", price: 2000, cost: 1200, attrs: { maxCuFt: 25 } });
const coolL = item({ id: 51, type: "cooling", price: 3500, cost: 2200, attrs: { maxCuFt: 60, needsElectrician: true } });
const ins = item({ id: 60, type: "addon", price: 4, cost: 2, attrs: { code: "insulation", basis: "sqft" } });
const floorFlat = item({ id: 61, type: "addon", price: 15, cost: 6, attrs: { code: "floor_flat", basis: "sqft" } });
const floorElev = item({ id: 62, type: "addon", price: 35, cost: 14, attrs: { code: "floor_elevated", basis: "sqft" } });
const elec = item({ id: 63, type: "addon", price: 95, cost: 70, attrs: { code: "electrician", basis: "hour", defaultQty: 3 } });
const shelf = item({ id: 64, type: "addon", price: 150, cost: 50, attrs: { code: "shelf_removal", basis: "flat" } });
const ALL = [oak, walnut, peg, door, climDoor, display, light, coolS, coolL, ins, floorFlat, floorElev, elec, shelf];

// 48" wide × 24" deep × 96" high closet
const M = { widthIn: 48, depthIn: 24, heightIn: 96, doorWidthIn: 30, doorHeightIn: 80 };
const display_pkg = { id: 1, code: "display", name: "Display", climate: false, minPrice: 2999 };
const climate_pkg = { id: 3, code: "climate", name: "Climate Cellar", climate: true, minPrice: 6999 };

describe("areas", () => {
  it("sides + back + ceiling, door wall not clad", () => {
    const a = closetAreas(M);
    expect(a.sidesSqft).toBe(32); // 2 × 24 × 96 / 144
    expect(a.backSqft).toBe(32); // 48 × 96 / 144
    expect(a.ceilingSqft).toBe(8); // 48 × 24 / 144
    expect(a.cladSqft).toBe(72);
    // insulation adds door wall minus opening: 32 − 30×80/144
    expect(a.insulationSqft).toBeCloseTo(72 + 32 - 16.6667, 1);
  });
  it("sloped ceiling uses the average height", () => {
    expect(effectiveHeight({ heightIn: 96, lowSideHeightIn: 48 })).toBe(72);
    expect(effectiveHeight({ heightIn: 96, lowSideHeightIn: 120 })).toBe(96);
  });
  it("volume in cubic feet", () => {
    expect(closetVolumeCuFt(M)).toBe(64); // 48×24×96/1728
  });
});

describe("racks", () => {
  it("fits units per wall", () => {
    const sides = fitRacks(M, peg, "sides", S);
    // side usable: 24 − 2 − 2 = 20 → 1 across; height 96 − 6 = 90 → 3 high
    expect(sides.map((w) => w.units)).toEqual([3, 3]);
    const back = fitRacks(M, peg, "sides_back", S);
    // side: 24 − 2 − 6 = 16 → 1 across; back: 48 − 12 = 36 → 3 across
    expect(back.map((w) => w.units)).toEqual([3, 3, 9]);
  });
});

describe("cooling", () => {
  it("picks the smallest unit rated for the volume", () => {
    expect(pickCoolingUnit(ALL, 20)?.id).toBe(50);
    expect(pickCoolingUnit(ALL, 40)?.id).toBe(51);
    expect(pickCoolingUnit(ALL, 100)).toBeNull();
  });
});

describe("rounding", () => {
  it("rules", () => {
    expect(applyRounding(3412.4, "nearest_10")).toBe(3410);
    expect(applyRounding(3412.4, "nearest_50")).toBe(3400);
    expect(applyRounding(3412.4, "up_99")).toBe(3499);
    expect(applyRounding(3499, "up_99")).toBe(3499);
    expect(applyRounding(3412.456, "none")).toBe(3412.46);
  });
});

describe("priceQuote", () => {
  const base = { measurements: M, items: ALL, settings: S };

  it("Display package: laminate with waste, racks, fixed items, package minimum", () => {
    const q = priceQuote({ ...base, pkg: display_pkg, selections: { woodSidesId: 1, woodBackId: 2, woodCeilingId: 1, rackId: 10, rackLayout: "sides", doorId: 20, displayId: 30, lightingId: 40 } });
    const lam = q.lines.filter((l) => l.kind === "laminate");
    // oak: (32 + 8) × 1.1 = 44 sqft × $20 = 880 ; walnut: 32 × 1.1 = 35.2 × $30 = 1056
    expect(lam.map((l) => l.price)).toEqual([880, 1056]);
    expect(q.rackUnits).toBe(6);
    expect(q.bottles).toBe(54);
    expect(q.subtotal).toBe(880 + 1056 + 600 + 900 + 150 + 120);
    expect(q.total).toBe(q.subtotal); // 3706 > 2999
    expect(q.minimumAdjustment).toBe(0);
    expect(q.deposit).toBe(q.total / 2);
  });

  it("never below the package minimum", () => {
    const q = priceQuote({ ...base, pkg: display_pkg, selections: { displayId: 30 } });
    expect(q.subtotal).toBe(150);
    expect(q.total).toBe(2999);
    expect(q.minimumAdjustment).toBe(2849);
  });

  it("markup, discount (capped), rounding", () => {
    const s = { ...S, markupPct: 20, roundingRule: "nearest_10" as const };
    const q = priceQuote({ ...base, settings: s, pkg: null, selections: { doorId: 20, displayId: 30 }, discountPct: 25 });
    expect(q.subtotal).toBe(1260); // (900 + 150) × 1.2
    expect(q.discountPct).toBe(10);
    expect(q.warnings).toContain("discount_capped");
    expect(q.discount).toBe(126);
    expect(q.total).toBe(1130); // 1134 → 1130
  });

  it("Climate: cooling by volume, insulation, electrician auto-added, door warning", () => {
    const q = priceQuote({ ...base, pkg: climate_pkg, selections: { doorId: 20 } });
    const cool = q.lines.find((l) => l.kind === "cooling");
    expect(cool?.itemId).toBe(51); // 64 cu ft > 25 → no fit for small; 60 is too small too
    expect(q.warnings).toContain("no_cooling_unit");
    expect(q.lines.some((l) => l.kind === "insulation")).toBe(true);
    expect(q.lines.find((l) => l.itemId === 63)?.qty).toBe(3);
    expect(q.warnings).toContain("door_not_climate");
  });

  it("Climate in a smaller closet picks the small unit, no electrician", () => {
    const q = priceQuote({ ...base, measurements: { ...M, widthIn: 30 }, pkg: climate_pkg, selections: { doorId: 21 } });
    expect(q.volumeCuFt).toBe(40);
    expect(q.lines.find((l) => l.kind === "cooling")?.itemId).toBe(51);
    const q2 = priceQuote({ ...base, measurements: { widthIn: 30, depthIn: 20, heightIn: 60 }, pkg: climate_pkg, selections: {} });
    expect(q2.lines.find((l) => l.kind === "cooling")?.itemId).toBe(50);
    expect(q2.lines.some((l) => l.itemId === 63)).toBe(false);
  });

  it("floor flat vs elevated, shelf removal auto-added", () => {
    const flat = priceQuote({ ...base, pkg: null, measurements: { ...M, shelvingToRemove: true }, selections: { floor: "flat" } });
    expect(flat.lines.find((l) => l.kind === "floor")?.price).toBe(120); // 8 sqft × 15
    expect(flat.lines.some((l) => l.itemId === 64)).toBe(true);
    const elev = priceQuote({ ...base, pkg: null, measurements: M, selections: { floor: "elevated" } });
    expect(elev.lines.find((l) => l.kind === "floor")?.price).toBe(280);
  });

  it("missing measurements still prices fixed items", () => {
    const q = priceQuote({ ...base, measurements: {}, pkg: null, selections: { doorId: 20, woodSidesId: 1, rackId: 10 } });
    expect(q.warnings).toContain("missing_measurements");
    expect(q.total).toBe(900);
  });

  it("cost and margin for admin, hidden in publicQuote", () => {
    const q = priceQuote({ ...base, pkg: null, selections: { doorId: 20, displayId: 30 } });
    expect(q.totalCost).toBe(450);
    expect(q.margin).toBe(600);
    const p = publicQuote(q);
    expect(p.totalCost).toBeNull();
    expect(p.lines.every((l) => l.cost === null)).toBe(true);
  });

  it("trip fee from settings", () => {
    const q = priceQuote({ ...base, settings: { ...S, tripFee: 75 }, pkg: null, selections: {} });
    expect(q.lines.find((l) => l.kind === "trip_fee")?.price).toBe(75);
  });
});

import { applyChangeToSelections, repriceForClient } from "@/domain/client-change";

describe("client changes", () => {
  const snapSettings = { ...S, markupPct: 10 };
  const base = { measurements: M, items: ALL, settings: snapSettings, pkg: display_pkg };
  const sel = { woodSidesId: 1, woodBackId: 1, woodCeilingId: 1, rackId: 10, doorId: 20 };
  const sent = priceQuote({ ...base, selections: sel });
  const snapshot = { items: [oak, peg, door], settings: snapSettings, package: display_pkg, measurements: M, selections: sel, discountPct: 0 };

  it("wood change applies to every clad surface", () => {
    expect(applyChangeToSelections(sel, { kind: "wood", itemId: 2 })).toMatchObject({ woodSidesId: 2, woodBackId: 2, woodCeilingId: 2 });
    const one = applyChangeToSelections({ woodSidesId: 1 }, { kind: "wood", itemId: 2 });
    expect(one.woodSidesId).toBe(2);
    expect(one.woodBackId).toBeUndefined();
  });

  it("uses the snapshot's prices and settings, not today's", () => {
    const todayOak = { ...oak, price: 999 };
    const todayWalnut = { ...walnut, price: 30 };
    const same = repriceForClient(snapshot, [todayOak, todayWalnut, peg, door], sel);
    expect(same.result.total).toBe(sent.total); // oak still at its sent price
    const changed = repriceForClient(snapshot, [todayOak, todayWalnut, peg, door], applyChangeToSelections(sel, { kind: "wood", itemId: 2 }));
    // 72 sqft × 1.1 waste × $30 × 1.1 markup = 2613.6 more wood cost vs 1742.4 for oak
    expect(changed.result.total - sent.total).toBeCloseTo(2613.6 - 1742.4, 1);
    expect(changed.snapshot.items.some((i) => i.id === 2)).toBe(true);
  });
});

import { publicAttrs } from "@/domain/types";

describe("admin-only catalog fields", () => {
  it("strips supplier, SKU and product URL", () => {
    const a = publicAttrs({ colorFamily: "Dark", supplier: "Acme", sku: "X1", productUrl: "https://acme.example/x1" });
    expect(a).toEqual({ colorFamily: "Dark" });
  });
});

import { clientOptions } from "@/domain/client-change";

describe("thermometers", () => {
  const items = ALL;
  const base = { measurements: M, items, settings: S };
  it("is charged on Display packages", () => {
    const q = priceQuote({ ...base, pkg: display_pkg, selections: { doorId: 20, displayId: 30 } });
    expect(q.lines.some((l) => l.kind === "display")).toBe(true);
  });
  it("is never a separate line on Climate (comes with the cooling system)", () => {
    const sel = { woodSidesId: 1, rackId: 10, doorId: 21, lightingId: 40 };
    const without = priceQuote({ ...base, pkg: climate_pkg, selections: sel });
    const withIt = priceQuote({ ...base, pkg: climate_pkg, selections: { ...sel, displayId: 30 } });
    expect(withIt.lines.some((l) => l.kind === "display")).toBe(false);
    expect(withIt.total).toBe(without.total);
  });
  it("is not offered to Climate clients", () => {
    const snap = { items, settings: S, measurements: M, selections: {}, discountPct: 0 };
    expect(clientOptions(items, items, {}, { ...snap, package: climate_pkg }).display).toHaveLength(0);
    expect(clientOptions(items, items, {}, { ...snap, package: display_pkg }).display.length).toBeGreaterThan(0);
  });
});

import { effectiveLayout, rackLayoutFor, typeMeasurements } from "@/domain/pricing";

describe("double doors and size presets", () => {
  const base = { items: ALL, settings: S, pkg: display_pkg };
  it("prices double doors ×2", () => {
    const one = priceQuote({ ...base, measurements: M, selections: { doorId: 20 } });
    const two = priceQuote({ ...base, measurements: { ...M, doorCount: 2 }, selections: { doorId: 20 } });
    const d1 = one.lines.find((l) => l.kind === "door")!, d2 = two.lines.find((l) => l.kind === "door")!;
    expect(d2.qty).toBe(2);
    expect(d2.price).toBe(2 * d1.price);
    expect(d2.detail).toBe("double");
  });
  it("cellar types set doors, rack walls and standard size", () => {
    const m = typeMeasurements("ultrawide", S, { notes: "x", lowSideHeightIn: 40 });
    expect(m).toMatchObject({ cellarType: "ultrawide", estimated: true, doorCount: 2, sidePanel: false, notes: "x", widthIn: 96 });
    expect(m.lowSideHeightIn).toBeUndefined();
    expect(typeMeasurements("wide", S)).toMatchObject({ doorCount: 1, sidePanel: true, panelWidthIn: 30 });
    expect(typeMeasurements("small", S).doorCount).toBe(1);
    expect(rackLayoutFor("small")).toBe("right_back");
    expect(rackLayoutFor("regular")).toBe("sides");
    expect(rackLayoutFor("wide")).toBe("sides_back");
    expect(rackLayoutFor("ultrawide")).toBe("sides_back");
  });
  it("measured types keep width/depth, fall back to the standard door width; height comes from the door", () => {
    const m = typeMeasurements("regular", S, { widthIn: 50, depthIn: 28, heightIn: 90, doorWidthIn: undefined }, false);
    expect(m).toMatchObject({ widthIn: 50, depthIn: 28, heightIn: 100, doorWidthIn: 30, doorHeightIn: 80, cellarType: "regular" });
    expect(m.estimated).toBeUndefined();
  });
  it("cellar height = door height + ceiling above the door", () => {
    expect(typeMeasurements("small", S)).toMatchObject({ doorHeightIn: 80, heightIn: 100 });
    const tall = typeMeasurements("small", S, {}, true, 96);
    expect(tall).toMatchObject({ doorHeightIn: 96, heightIn: 116 });
    expect(typeMeasurements("small", { ...S, ceilingAboveDoorIn: 12 }, {}, true, 96).heightIn).toBe(108);
    // A taller cellar needs more material.
    expect(closetAreas(tall).cladSqft).toBeGreaterThan(closetAreas(typeMeasurements("small", S)).cladSqft);
  });
  it("small cellars: racks on the right wall and the back wall only", () => {
    const m = typeMeasurements("small", S);
    const walls = fitRacks(m, peg, effectiveLayout(m, {}), S);
    expect(walls.map((w) => w.wall)).toEqual(["right", "back"]);
    // Back wall: one corner loses the rack depth, the bare corner only the clearance.
    expect(walls[1].usableLengthIn).toBe(30 - 6 - S.rackWallClearanceIn);
  });
  it("the type's rack walls override the stored layout", () => {
    const q = priceQuote({ items: ALL, settings: S, pkg: display_pkg, measurements: typeMeasurements("regular", S), selections: { rackId: 10, rackLayout: "sides_back" } });
    expect(q.racks.map((w) => w.wall)).toEqual(["left", "right"]);
  });
  it("wide cellars add the door's side panel; missing price warns", () => {
    const m = typeMeasurements("wide", S);
    const priced = item({ id: 22, type: "door", price: 900, cost: 400, attrs: { sidePanelPrice: 500, sidePanelCost: 200 } });
    const q = priceQuote({ items: [...ALL, priced], settings: S, pkg: display_pkg, measurements: m, selections: { doorId: 22 } });
    const doors = q.lines.filter((l) => l.kind === "door");
    expect(doors.map((l) => [l.qty, l.price, l.cost, l.detail])).toEqual([[1, 900, 400, undefined], [1, 500, 200, "side_panel"]]);
    expect(q.warnings).not.toContain("side_panel_price_missing");
    const q2 = priceQuote({ items: ALL, settings: S, pkg: display_pkg, measurements: m, selections: { doorId: 20 } });
    expect(q2.warnings).toContain("side_panel_price_missing");
  });
  it("insulation subtracts the side panel", () => {
    const m = typeMeasurements("wide", S);
    expect(closetAreas({ ...m, sidePanel: false }).insulationSqft - closetAreas(m).insulationSqft).toBeCloseTo((30 * 80) / 144, 1);
  });
  it("insulation subtracts both door openings", () => {
    const wide = { ...M, widthIn: 96 };
    const a1 = closetAreas(wide), a2 = closetAreas({ ...wide, doorCount: 2 });
    expect(a1.insulationSqft - a2.insulationSqft).toBeCloseTo((30 * 80) / 144, 1);
  });
});

import { matchDoor } from "@/domain/pricing";
describe("door height", () => {
  const door = (id: number, name: string, price: number, h?: number) => ({ id, type: "door", name, price, cost: null, attrs: h ? { doorHeightIn: h } : {}, images: [] }) as unknown as PriceItem;
  const doors = [door(1, "Glass door - white frame", 1450, 80), door(2, "Glass door - white frame 96\"", 1950, 96), door(3, "Black door", 1200, 80), door(4, "Any-height door", 1700)];
  it("switches to the same door's version for the height, else the cheapest that fits", () => {
    expect(matchDoor(1, doors, 96)).toBe(2);
    expect(matchDoor(2, doors, 80)).toBe(1);
    expect(matchDoor(1, doors, 80)).toBe(1);
    expect(matchDoor(3, doors, 96)).toBe(4); // no 96" black door: cheapest that fits 96
    expect(matchDoor(4, doors, 96)).toBe(4); // doors without a height fit any
  });
  it("warns when the door doesn't match the door height", () => {
    const q = priceQuote({ items: [...ALL, doors[0]], settings: S, pkg: display_pkg, measurements: { ...M, doorHeightIn: 96 }, selections: { doorId: 1 } });
    expect(q.warnings).toContain("door_height_mismatch");
  });
});
