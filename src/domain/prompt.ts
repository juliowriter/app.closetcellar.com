/** Builds the rendering prompt from the admin template + render descriptions of the chosen options. */
import type { PriceItem, Selections } from "./types";

/** The opening sentence used by older templates; `{base}` replaces it (photo vs template base). */
export const LEGACY_TEMPLATE_OPENING = "Photorealistic interior photo. Transform the closet in the first image into a finished, built-in residential wine cellar, photographed from the exact same camera position, lens and lighting as the original photo.";
export const LEGACY_TEMPLATE_DOOR_LINE = "Door: {door}, shown {door_state}.";

export const DEFAULT_PROMPT_TEMPLATE = `{base}

Wall finish: side walls {wood_sides}; back wall {wood_back}; ceiling {wood_ceiling}.
Wine racks: {racks}, installed {layout}, filled with wine bottles.
Door: {door_count}, {door}, shown {door_state}.
Lighting: {lighting}.
Floor inside the cellar: {floor}.
{cooling}
{style}`;

export type PromptBase = "photo" | "template";

/** Rules appended to every prompt (not editable). */
export function fixedRules(o: { doorCount: 1 | 2; base: PromptBase }): string[] {
  return [
    o.base === "photo"
      ? "Keep the surrounding room, walls, trim, baseboards, floor, ceiling and the door opening exactly as photographed: same size, position, perspective and colors. Only the inside of the closet and its door change."
      : "Keep the camera angle, framing and overall layout of the first image; replace its finishes, racks, door and lighting with the ones described.",
    o.doorCount === 2
      ? "The opening has exactly two matching glass doors meeting in the middle (double doors): no glass side panels, no sidelights, no transoms, no other doors."
      : "The opening is exactly one door wide: no glass side panels, no sidelights, no transoms, no extra doors.",
    o.doorCount === 2 ? "Both doors are glass doors with the chosen frame and handles." : "The door is a glass door with the chosen frame and handle.",
    "No thermometer, thermostat or wall display is shown.",
    "Wine bottles have generic, unreadable labels: no brand names, no legible text or logos.",
    "No people, no text overlays, no watermarks.",
  ];
}

/** The single-door, photo-based rules (shown in Admin → Rendering). */
export const FIXED_RULES = fixedRules({ doorCount: 1, base: "photo" });

const BASE: Record<PromptBase, string> = {
  photo: LEGACY_TEMPLATE_OPENING,
  template: "Photorealistic interior photo of a finished, built-in residential wine cellar in a closet. Use the first image as the layout and camera reference (a similar closet cellar) and restyle it with the finishes below, photographed from the same camera position, lens and lighting.",
};

export interface PromptInput {
  template: string;
  items: Map<number, PriceItem>;
  selections: Selections;
  location?: string;
  doorState: "open" | "closed";
  climate: boolean;
  hasStyleReference: boolean;
  /** "template" when there is no closet photo and a library template is the first image. Default "photo". */
  base?: PromptBase;
  doorCount?: 1 | 2;
}

const LAYOUT: Record<string, string> = {
  sides: "floor to ceiling on both side walls",
  sides_back: "floor to ceiling on both side walls and across the back wall",
};

export function buildPrompt(p: PromptInput): string {
  const base = p.base ?? "photo";
  const doors = p.doorCount === 2 ? 2 : 1;
  // Older templates start with the photo sentence and have no {door_count}: adapt them.
  let template = p.template;
  if (base === "template" && template.includes(LEGACY_TEMPLATE_OPENING)) template = template.replace(LEGACY_TEMPLATE_OPENING, "{base}");
  if (doors === 2 && template.includes(LEGACY_TEMPLATE_DOOR_LINE)) template = template.replace(LEGACY_TEMPLATE_DOOR_LINE, "Door: {door_count}, {door}, shown {door_state}.");
  const d = (id: number | null | undefined, fallback: string) => {
    const it = id ? p.items.get(id) : undefined;
    return it ? (it.renderDescription || it.name) : fallback;
  };
  const floor = p.selections.floor === "elevated"
    ? "a raised platform floor finished to match the walls"
    : p.selections.floor === "flat" ? "new flat flooring finished to match the walls" : "keep the existing floor";
  const values: Record<string, string> = {
    wood_sides: d(p.selections.woodSidesId, "warm natural wood laminate"),
    wood_back: d(p.selections.woodBackId, d(p.selections.woodSidesId, "warm natural wood laminate")),
    wood_ceiling: d(p.selections.woodCeilingId, d(p.selections.woodSidesId, "warm natural wood laminate")),
    racks: d(p.selections.rackId, "wall-mounted metal peg wine racks"),
    layout: LAYOUT[p.selections.rackLayout ?? "sides"],
    door: d(p.selections.doorId, "a frameless clear glass door with a slim vertical handle"),
    door_count: doors === 2 ? "a pair of matching double doors" : "a single door",
    door_state: p.doorState === "open"
      ? (doors === 2 ? "both doors partly open, swung inward so the racks are clearly visible" : "partly open, swung inward so the racks are clearly visible")
      : "closed, with the racks clearly visible through the glass",
    base: BASE[base],
    display: "", // thermometers are not rendered; kept so older templates with {display} still work
    lighting: d(p.selections.lightingId, "warm LED lighting"),
    floor,
    location: (p.location ?? "").replace(/_/g, " "),
    cooling: p.climate ? "A compact wine cooling unit is integrated discreetly; do not show exposed equipment or ductwork." : "",
    style: p.hasStyleReference ? "Use the second image only as a style reference for finish, rack arrangement and mood; keep the geometry of the first image." : "",
  };
  const body = template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "").replace(/\n{3,}/g, "\n\n").trim();
  return `${body}\n\nRules:\n${fixedRules({ doorCount: doors, base }).map((r) => `- ${r}`).join("\n")}`;
}
