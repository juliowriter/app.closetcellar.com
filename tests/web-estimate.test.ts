import { describe, expect, it } from "vitest";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { webMeasurements, webSelections, webStateSchema, type WebState } from "@/domain/web-estimate";
import { DEFAULT_PRICING } from "@/domain/pricing";
import { ESTIMATE_TERMS_VERSION, QUOTE_COPY } from "@/i18n/quote-copy";
import type { PriceItem } from "@/domain/types";

const base: WebState = { lang: "en", location: "kitchen", mode: "preset", type: "ultrawide", packageId: 1 };
const item = (id: number, type: PriceItem["type"], attrs: PriceItem["attrs"] = {}): PriceItem =>
  ({ id, type, name: `#${id}`, price: 10, cost: 5, attrs, images: [] }) as unknown as PriceItem;

describe("web estimate", () => {
  it("ultra-wide standard size: double doors, flagged as estimated", () => {
    const m = webMeasurements(base, DEFAULT_PRICING)!;
    expect(m).toMatchObject({ widthIn: 96, doorCount: 2, cellarType: "ultrawide", estimated: true });
  });
  it("needs a type; own measurements need width, depth and height", () => {
    expect(webMeasurements({ ...base, type: null }, DEFAULT_PRICING)).toBeNull();
    expect(webMeasurements({ ...base, mode: "measured", dims: { widthIn: 48, depthIn: 24 } }, DEFAULT_PRICING)).toBeNull();
    const m = webMeasurements({ ...base, type: "wide", mode: "measured", dims: { widthIn: 70, depthIn: 30, heightIn: 96 } }, DEFAULT_PRICING)!;
    expect(m).toMatchObject({ widthIn: 70, doorWidthIn: 30, doorHeightIn: 80, sidePanel: true, cellarType: "wide" });
    expect(m.estimated).toBeUndefined();
  });
  it("only accepts active items of the right type; Climate gets climate doors and no thermometer", () => {
    const active = [item(1, "wood"), item(2, "rack"), item(3, "door"), item(4, "door", { climateReady: true }), item(5, "display")];
    const defaults = { woodSidesId: 9, rackId: 8, doorId: 4, displayId: 5 };
    const s = webSelections({ ...base, woodId: 2, rackId: 2, doorId: 3, displayId: 5 }, defaults, active, true);
    expect(s).toMatchObject({ woodSidesId: 9, rackId: 2, doorId: 4, displayId: null, lightColor: "warm" });
    const d = webSelections({ ...base, woodId: 1, doorId: 3 }, defaults, active, false);
    expect(d).toMatchObject({ woodSidesId: 1, woodBackId: 1, woodCeilingId: 1, doorId: 3, displayId: 5 });
  });
  it("rejects bad state", () => {
    expect(webStateSchema.safeParse({ ...base, location: "garage" }).success).toBe(false);
    expect(webStateSchema.safeParse({ ...base, mode: "measured", dims: { widthIn: 5000 } }).success).toBe(false);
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
