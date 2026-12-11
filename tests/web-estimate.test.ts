import { describe, expect, it } from "vitest";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { webFromPrice, webMeasurements, webSelections, webStateSchema, type WebState } from "@/domain/web-estimate";
import { DEFAULT_PRICING } from "@/domain/pricing";
import { ESTIMATE_TERMS_VERSION, QUOTE_COPY } from "@/i18n/quote-copy";
import type { PriceItem } from "@/domain/types";

const base: WebState = { lang: "en", location: "kitchen", type: "ultrawide", packageId: 1 };
const item = (id: number, type: PriceItem["type"], attrs: PriceItem["attrs"] = {}): PriceItem =>
  ({ id, type, name: `#${id}`, price: 10, cost: 5, attrs, images: [] }) as unknown as PriceItem;

describe("web estimate", () => {
  it("ultra-wide standard size: double doors, flagged as estimated", () => {
    const m = webMeasurements(base, DEFAULT_PRICING)!;
    expect(m).toMatchObject({ widthIn: 96, doorCount: 2, cellarType: "ultrawide", estimated: true });
  });
  it("needs a type; the door height sets the cellar height", () => {
    expect(webMeasurements({ ...base, type: null }, DEFAULT_PRICING)).toBeNull();
    expect(webMeasurements(base, DEFAULT_PRICING)).toMatchObject({ doorHeightIn: 80, heightIn: 100 });
    const m = webMeasurements({ ...base, type: "wide", doorHeightIn: 96 }, DEFAULT_PRICING)!;
    expect(m).toMatchObject({ widthIn: 72, doorWidthIn: 30, doorHeightIn: 96, heightIn: 116, sidePanel: true, cellarType: "wide", estimated: true });
  });
  it("only accepts active items of the right type; Climate gets climate doors and no thermometer", () => {
    const active = [item(1, "wood"), item(2, "rack"), item(3, "door"), item(4, "door", { climateReady: true }), item(5, "display")];
    const defaults = { woodSidesId: 9, rackId: 8, doorId: 4, displayId: 5 };
    const s = webSelections({ ...base, woodId: 2, rackId: 2, doorId: 3, displayId: 5 }, defaults, active, true);
    expect(s).toMatchObject({ woodSidesId: 9, rackId: 2, doorId: 4, displayId: null, lightColor: "warm" });
    const d = webSelections({ ...base, woodId: 1, doorId: 3 }, defaults, active, false);
    expect(d).toMatchObject({ woodSidesId: 1, woodBackId: 1, woodCeilingId: 1, doorId: 3, displayId: 5 });
  });
  it("starting price: cheapest wood, door and rack, never above what the client can pick; grows with size and door height", () => {
    const active = [
      item(1, "wood", {}), item(2, "wood", {}), item(3, "rack", { unitWidthIn: 24, unitHeightIn: 36, depthIn: 12, bottlesPerUnit: 20 }),
      item(4, "door", {}), item(5, "door", { climateReady: true }), item(6, "display"),
    ].map((x, i) => ({ ...x, price: [5, 9, 100, 900, 2500, 60][i] }));
    const pkg = { id: 1, code: "display", name: "Display", climate: false, minPrice: 0 };
    const from = (type: "small" | "wide", h: 80 | 96, p = pkg) => webFromPrice({ type, doorHeightIn: h, pricing: DEFAULT_PRICING, active, pkg: p, defaults: { woodSidesId: 2, doorId: 4, displayId: 6 } })!;
    expect(from("small", 80)).toBeGreaterThan(0);
    expect(from("small", 96)).toBeGreaterThan(from("small", 80));
    expect(from("wide", 80)).toBeGreaterThan(from("small", 80));
    // Climate packages only use climate-ready doors.
    expect(from("small", 80, { ...pkg, climate: true })).toBeGreaterThan(from("small", 80));
  });
  it("rejects bad state", () => {
    expect(webStateSchema.safeParse({ ...base, location: "garage" }).success).toBe(false);
    expect(webStateSchema.safeParse({ ...base, doorHeightIn: 90 }).success).toBe(false);
  });
  it("phone numbers: US default, international with +, normalised to E.164", () => {
    expect(parsePhoneNumberFromString("(212) 736-5000", "US")?.number).toBe("+12127365000");
    expect(parsePhoneNumberFromString("+55 11 91234-5678", "US")?.number).toBe("+5511912345678");
    expect(parsePhoneNumberFromString("123", "US")?.isValid() ?? false).toBe(false);
  });
  it("estimate terms exist in every language with the same number of points", () => {
    expect(ESTIMATE_TERMS_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const n = QUOTE_COPY.en.terms({ estimate: true, days: 30 }).length;
    for (const l of ["en", "pt", "es"] as const) {
      expect(QUOTE_COPY[l].terms({ estimate: true, days: 30 })).toHaveLength(n);
      expect(QUOTE_COPY[l].terms({ estimate: false, days: 30 }).at(-1)).toContain("30");
      expect(Object.keys(QUOTE_COPY[l].web.errors).sort()).toEqual(Object.keys(QUOTE_COPY.en.web.errors).sort());
    }
  });
});
