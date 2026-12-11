import { describe, expect, it } from "vitest";
import { buildOpenPrompt, buildPrompt, DEFAULT_PROMPT_TEMPLATE, type PromptInput } from "@/domain/prompt";
import { imagePositions } from "@/server/renders";
import type { PriceItem } from "@/domain/types";

const it_ = (p: Partial<PriceItem> & Pick<PriceItem, "id" | "type">): PriceItem => ({ name: `#${p.id}`, price: 0, cost: null, attrs: {}, renderDescription: "", ...p });
const items = new Map<number, PriceItem>([
  [1, it_({ id: 1, type: "wood", renderDescription: "dark walnut laminate" })],
  [2, it_({ id: 2, type: "rack", renderDescription: "brushed gold peg racks", attrs: { rackType: "peg", finish: "Gold" } })],
  [3, it_({ id: 3, type: "rack", renderDescription: "matte black label-forward racks", attrs: { rackType: "label_forward", finish: "Black" } })],
  [4, it_({ id: 4, type: "door", renderDescription: "white-framed glass door" })],
  [5, it_({ id: 5, type: "display", renderDescription: "square digital thermometer-hygrometer" })],
]);
const base: PromptInput = {
  template: DEFAULT_PROMPT_TEMPLATE, items, location: "kitchen", doorState: "closed", climate: false, type: "small",
  selections: { woodSidesId: 1, rackId: 2, doorId: 4, displayId: 5, lightColor: "warm" }, images: { reference: 1 },
};

describe("render prompt", () => {
  it("template base: keeps the reference geometry and creates surroundings for the room", () => {
    const p = buildPrompt(base);
    expect(p).toContain("Image 1 is the reference for the cellar");
    expect(p).toContain("a modern kitchen");
    expect(p).toContain("wine racks on the right side wall and across the back wall");
    expect(p).toContain("2700K");
    expect(p).not.toContain("client's real space");
  });
  it("client photo base: keeps the client's surroundings; reference is image 2", () => {
    const p = buildPrompt({ ...base, images: { photo: 1, reference: 2 } });
    expect(p).toContain("Image 1 is the client's real space");
    expect(p).toContain("shown in image 2");
    expect(p).not.toContain("a modern kitchen");
  });
  it("adapts racks that differ from the reference; not when they match", () => {
    expect(buildPrompt(base)).toMatch(/cork-forward.*replace them with these racks/);
    expect(buildPrompt({ ...base, selections: { ...base.selections, rackId: 3 } })).not.toContain("replace them");
  });
  it("the chosen rack's product photo overrides the reference's racks", () => {
    const p = buildPrompt({ ...base, images: { reference: 1, rack: 2 } });
    expect(p).toContain("look exactly like the rack product in image 2");
    expect(p).toContain("replace them with the image 2 racks");
    expect(p).toContain("must match the rack product in image 2; do not copy the rack style of image 1");
  });
  it("thermometer on the back wall for Display; cooling unit (image n) for Climate", () => {
    expect(buildPrompt(base)).toContain("10 inches below the ceiling and 10 inches from the left side wall");
    const c = buildPrompt({ ...base, climate: true, images: { photo: 1, reference: 2, cooling: 3 } });
    expect(c).not.toContain("thermometer-hygrometer");
    expect(c).toContain("The wine cooling unit shown in image 3 is mounted centered at the top of the back wall");
  });
  it("door setup per type", () => {
    expect(buildPrompt({ ...base, type: "wide" })).toContain("fixed glass side panel on its right in the same frame");
    expect(buildPrompt({ ...base, items: new Map([...items, [4, it_({ id: 4, type: "door", renderDescription: "a single clear glass door" })]]), type: "ultrawide" })).toContain("each one: clear glass door");
    expect(buildPrompt({ ...base, type: "wide" })).toContain("one glass door plus one fixed glass side panel");
    const u = buildPrompt({ ...base, type: "ultrawide", doorState: "open" });
    expect(u).toContain("pair of matching glass double doors");
    expect(u).toContain("both doors open");
    expect(buildPrompt({ ...base, type: "regular" })).toContain("the back wall has no racks");
  });
  it("light colors", () => {
    expect(buildPrompt({ ...base, selections: { ...base.selections, lightColor: "daylight" } })).toContain("5000K");
    expect(buildPrompt({ ...base, selections: { ...base.selections, lightColor: "neutral" } })).toContain("4000K");
  });
});

describe("image order", () => {
  it("photo, reference, cooling, style", () => {
    expect(imagePositions({ templateRefId: 9 })).toEqual({ photo: undefined, reference: 1, rack: undefined, cooling: undefined, style: undefined });
    expect(imagePositions({ inputPhotoId: 1, templateRefId: 9, rackImageKey: "k", coolingRefId: 8, styleRefId: 7 })).toEqual({ photo: 1, reference: 2, rack: 3, cooling: 4, style: 5 });
    expect(imagePositions({ templateRefId: 9, styleRefId: 7 })).toEqual({ photo: undefined, reference: 1, rack: undefined, cooling: undefined, style: 2 });
  });
  it("96 in doors are described as tall; 80 in adds nothing", () => {
    expect(buildPrompt({ ...base, doorHeightIn: 96, ceilingAboveDoorIn: 20 })).toContain("tall door, about 8 ft (96 in) high, with the cellar ceiling about 20 in above the door frame");
    expect(buildPrompt({ ...base, doorHeightIn: 80 })).not.toContain("96 in");
    expect(buildPrompt({ ...base, type: "ultrawide", doorHeightIn: 96 })).toContain("tall doors");
  });
  it("door-open prompt: same scene as the closed image, only the doors open", () => {
    const p = buildOpenPrompt({ type: "ultrawide", closed: 1, reference: 2 });
    expect(p).toContain("Image 1 is a finished wine cellar with the doors closed");
    expect(p).toContain("both glass doors open");
    expect(p).toContain("stays identical to image 1");
    expect(p).toContain("Use image 2 only to see how the doors open");
    expect(buildOpenPrompt({ type: "wide", closed: 1, reference: 2 })).toContain("fixed side panel stays closed");
  });
});
