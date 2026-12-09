/** Builds the rendering prompt from the admin template + render descriptions of the chosen options. */
import type { PriceItem, Selections } from "./types";

export const DEFAULT_PROMPT_TEMPLATE = `Photorealistic interior photo. Transform the closet in the first image into a finished, built-in residential wine cellar, photographed from the exact same camera position, lens and lighting as the original photo.

Wall finish: side walls {wood_sides}; back wall {wood_back}; ceiling {wood_ceiling}.
Wine racks: {racks}, installed {layout}, filled with wine bottles.
Door: {door}, shown {door_state}.
Temperature display: {display}, mounted inside the cellar near the door, visible through the glass.
Lighting: {lighting}.
Floor inside the cellar: {floor}.
{cooling}
{style}`;

export const FIXED_RULES = [
  "Keep the surrounding room, walls, trim, baseboards, floor, ceiling and the door opening exactly as photographed: same size, position, perspective and colors. Only the inside of the closet and its door change.",
  "The opening is exactly one door wide: no glass side panels, no sidelights, no transoms, no extra doors.",
  "The door is a glass door with the chosen frame and handle; the temperature display shows the chosen digit color.",
  "Wine bottles have generic, unreadable labels: no brand names, no legible text or logos.",
  "No people, no text overlays, no watermarks.",
];

export interface PromptInput {
  template: string;
  items: Map<number, PriceItem>;
  selections: Selections;
  location?: string;
  doorState: "open" | "closed";
  climate: boolean;
  hasStyleReference: boolean;
}

const LAYOUT: Record<string, string> = {
  sides: "floor to ceiling on both side walls",
  sides_back: "floor to ceiling on both side walls and across the back wall",
};

export function buildPrompt(p: PromptInput): string {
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
    door_state: p.doorState === "open" ? "partly open, swung inward so the racks are clearly visible" : "closed, with the racks clearly visible through the glass",
    display: d(p.selections.displayId, "a small digital temperature display"),
    lighting: d(p.selections.lightingId, "warm LED lighting"),
    floor,
    location: (p.location ?? "").replace(/_/g, " "),
    cooling: p.climate ? "A compact wine cooling unit is integrated discreetly; do not show exposed equipment or ductwork." : "",
    style: p.hasStyleReference ? "Use the second image only as a style reference for finish, rack arrangement and mood; keep the geometry of the first image." : "",
  };
  const body = p.template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "").replace(/\n{3,}/g, "\n\n").trim();
  return `${body}\n\nRules:\n${FIXED_RULES.map((r) => `- ${r}`).join("\n")}`;
}
