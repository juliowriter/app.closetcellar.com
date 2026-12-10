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

describe("doors and base image", () => {
  it("single door from a photo by default", () => {
    const p = buildPrompt({ ...input, template: DEFAULT_PROMPT_TEMPLATE });
    expect(p).toContain("a single door");
    expect(p).toContain("exactly one door wide");
    expect(p).toContain("exactly as photographed");
  });
  it("double doors", () => {
    const p = buildPrompt({ ...input, template: DEFAULT_PROMPT_TEMPLATE, doorCount: 2, doorState: "open" });
    expect(p).toContain("a pair of matching double doors");
    expect(p).toContain("two matching glass doors");
    expect(p).toContain("both doors partly open");
    expect(p).not.toContain("exactly one door wide");
  });
  it("template base", () => {
    const p = buildPrompt({ ...input, template: DEFAULT_PROMPT_TEMPLATE, base: "template" });
    expect(p).toContain("layout and camera reference");
    expect(p).not.toContain("exactly as photographed");
  });
  it("adapts an older stored template", () => {
    const legacy = "Photorealistic interior photo. Transform the closet in the first image into a finished, built-in residential wine cellar, photographed from the exact same camera position, lens and lighting as the original photo.\n\nDoor: {door}, shown {door_state}.";
    const p = buildPrompt({ ...input, template: legacy, base: "template", doorCount: 2 });
    expect(p).toContain("layout and camera reference");
    expect(p).toContain("a pair of matching double doors");
  });
});
