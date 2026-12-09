import { describe, expect, it } from "vitest";
import { buildPrompt, DEFAULT_PROMPT_TEMPLATE } from "@/domain/prompt";
import type { PriceItem } from "@/domain/types";

const thermo: PriceItem = { id: 30, type: "display", name: "Thermometer — black, square", price: 99, cost: 35, attrs: {}, renderDescription: "black square thermometer" } as PriceItem;
const input = { items: new Map([[30, thermo]]), selections: { displayId: 30 }, doorState: "closed" as const, climate: false, hasStyleReference: false };

describe("render prompt", () => {
  it("never describes the chosen thermometer", () => {
    const p = buildPrompt({ ...input, template: DEFAULT_PROMPT_TEMPLATE });
    expect(p).not.toMatch(/black square thermometer|temperature display|digit/i);
    expect(p).toContain("No thermometer, thermostat or wall display is shown.");
  });
  it("leaves {display} empty in older templates", () => {
    const p = buildPrompt({ ...input, template: "Display: [{display}]" });
    expect(p).toContain("Display: []");
  });
});
