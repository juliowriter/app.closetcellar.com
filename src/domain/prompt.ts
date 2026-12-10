/**
 * Builds the rendering prompt from the admin template + render descriptions of the chosen options.
 * Every render uses a reference photo of the cellar type (door closed or open). With a client photo,
 * the client's space is image 1 and the reference follows; without one, the reference is image 1 and
 * the AI creates surroundings for the room.
 */
import type { CellarType, LightColor, PriceItem, Selections } from "./types";
import { doorSetup } from "./pricing";

export const DEFAULT_PROMPT_TEMPLATE = `{base}

Cellar layout: {layout}.
Walls: {walls}.
Wine racks: {racks}.
Door: {door}, shown {door_state}.
Lighting: {light}.
{thermometer}
{cooling}
Floor inside the cellar: {floor}.
{surroundings}
{style}`;

export const PROMPT_PLACEHOLDERS = "{base} {layout} {walls} {racks} {door} {door_state} {light} {thermometer} {cooling} {floor} {surroundings} {style} {location}";

export type PromptBase = "photo" | "template";

/** 1-based positions of the images sent to the model. */
export interface PromptImages { photo?: number; reference: number; rack?: number; cooling?: number; style?: number }

/** Rules appended to every prompt (not editable). */
export function fixedRules(o: { type: CellarType; base: PromptBase; images?: PromptImages }): string[] {
  const ref = o.images?.reference ?? (o.base === "photo" ? 2 : 1);
  const { doors, sidePanel } = doorSetup(o.type);
  return [
    o.base === "photo"
      ? `Everything outside the closet opening stays exactly as in image ${o.images?.photo ?? 1}: same room, walls, trim, floor, furniture, perspective and colors. Only the closet becomes the cellar.`
      : `Keep the cellar's geometry, proportions, rack positions and camera view from image ${ref}. Only the finishes, racks, door, lights and the surroundings change as described.`,
    doors === 2
      ? "The front has exactly two matching glass doors meeting in the middle (double doors): no side panels, no sidelights, no transoms."
      : sidePanel
        ? "The front has exactly one glass door plus one fixed glass side panel on its right, with matching frames: no other doors, sidelights or transoms."
        : "The front has exactly one glass door: no side panels, no sidelights, no transoms.",
    "Racks only on the walls listed in the layout.",
    ...(o.images?.rack ? [`The wine racks must match the rack product in image ${o.images.rack}; do not copy the rack style of image ${ref}.`] : []),
    "Wine bottles have generic, unreadable labels: no brand names, no legible text or logos.",
    "No people, no text overlays, no watermarks.",
  ];
}

/** Example rules (Admin → Rendering). */
export const FIXED_RULES = fixedRules({ type: "regular", base: "photo" });

const LAYOUT: Record<CellarType, string> = {
  small: "wine racks on the right side wall and across the back wall; the left side wall has no racks, only the wall finish",
  regular: "wine racks on the left and right side walls only; the back wall has no racks, only the wall finish",
  wide: "wine racks on both side walls and across the back wall",
  ultrawide: "wine racks on both side walls and across the back wall",
};

const LIGHT: Record<LightColor, string> = {
  warm: "warm white LED strips (2700K, golden amber glow)",
  neutral: "neutral white LED strips (4000K, soft natural white)",
  daylight: "daylight LED strips (5000K, crisp bright white)",
};

/** Surroundings the AI creates when there is no client photo. */
const ROOM: Record<string, string> = {
  kitchen: "a modern kitchen, with cabinetry and a stone countertop beside the cellar",
  pantry: "a kitchen pantry area, with cabinetry beside the cellar",
  dining: "a dining room, with a dining table and chairs near the cellar",
  game_room: "a game room lounge, with a sofa and a bar or pool table near the cellar",
  foyer: "a living room, with a sofa, side table and rug near the cellar",
  hallway: "a hallway, with painted walls, baseboards and a runner rug",
  under_stairs: "the space under a staircase, with the stairs rising above the cellar",
  other: "a tasteful living space",
};

export interface PromptInput {
  template: string;
  items: Map<number, PriceItem>;
  selections: Selections;
  location?: string;
  doorState: "open" | "closed";
  climate: boolean;
  type: CellarType;
  images: PromptImages;
}

export function buildPrompt(p: PromptInput): string {
  const base: PromptBase = p.images.photo ? "photo" : "template";
  const ref = p.images.reference;
  const { doors, sidePanel } = doorSetup(p.type);
  const item = (id: number | null | undefined) => (id ? p.items.get(id) : undefined);
  const d = (id: number | null | undefined, fallback: string) => { const it = item(id); return it ? (it.renderDescription || it.name) : fallback; };
  const wood = d(p.selections.woodSidesId, "warm natural wood laminate");

  const rack = item(p.selections.rackId);
  const rackType = rack?.attrs.rackType;
  const bottles = rackType === "label_forward" ? "bottles lying horizontally with labels facing out"
    : rackType === "cork_forward" ? "bottles lying horizontally stacked in rows, necks and corks pointing out toward the room"
    : rackType === "peg" ? "bottles held cork-forward, necks pointing out"
      : "bottles stored the way this rack type holds them";
  const sameAsRef = rackType === "label_forward" && /black/i.test(rack?.attrs.finish ?? rack?.name ?? "black");
  const racks = `${d(p.selections.rackId, "black label-forward metal wine racks")}, filled with ${bottles}`
    + (p.images.rack ? `; the racks look exactly like the rack product in image ${p.images.rack} (same frame shape, how the bottles sit, color and finish)` : "")
    + (sameAsRef ? "" : `; image ${ref} shows black label-forward racks: replace them${p.images.rack ? ` with the image ${p.images.rack} racks` : " with these racks"} in the same wall positions`);

  // The catalog text describes one door ("a single clear glass door…"); use it as the style only.
  const door = d(p.selections.doorId, "glass door with a slim vertical handle").replace(/^(a|an|one)\s+(single\s+)?/i, "");
  const doorText = doors === 2 ? `a pair of matching glass double doors, each one: ${door}`
    : sidePanel ? `one door (${door}) with a fixed glass side panel on its right in the same frame` : `a single ${door}`;

  const display = item(p.selections.displayId);
  const floor = p.selections.floor === "elevated" ? "a raised platform floor finished to match the walls"
    : p.selections.floor === "flat" ? "new flat flooring finished to match the walls" : "a simple wood floor";
  const room = ROOM[p.location ?? "other"] ?? ROOM.other;

  const values: Record<string, string> = {
    base: base === "photo"
      ? `Photorealistic photo. Image ${p.images.photo} is the client's real space with a closet. Keep the camera position, lens, framing and everything around the closet opening from image ${p.images.photo}, and turn the closet into the finished, built-in wine cellar shown in image ${ref}: same cellar layout and door setup, fitted to the opening.`
      : `Photorealistic photo of a finished, built-in residential wine cellar. Image ${ref} is the reference for the cellar: keep its geometry, proportions, door setup, rack positions and camera view, and restyle it as described below.`,
    layout: LAYOUT[p.type],
    walls: `side walls ${wood}; back wall ${d(p.selections.woodBackId, wood)}; ceiling ${d(p.selections.woodCeilingId, wood)}`,
    racks,
    door: doorText,
    door_state: p.doorState === "open"
      ? `${doors === 2 ? "both doors" : "the door"} open, swung out as in image ${ref}, so the racks are clearly visible`
      : "closed, with the racks clearly visible through the glass",
    light: `${LIGHT[p.selections.lightColor ?? "warm"]} running along the ceiling edges as in image ${ref}; the whole cellar glows in this light color`,
    thermometer: !p.climate && display
      ? `A small ${display.renderDescription || display.name} is mounted on the back wall, about 10 inches below the ceiling and 10 inches from the left side wall.`
      : "",
    cooling: p.climate
      ? `${p.images.cooling ? `The wine cooling unit shown in image ${p.images.cooling}` : "A compact black wine cooling unit"} is mounted centered at the top of the back wall, its front grille facing into the cellar.`
      : "",
    floor,
    surroundings: base === "template" ? `Replace the plain background around the cellar front with ${room}, realistic and tasteful, framing the cellar.` : "",
    style: p.images.style ? `Use image ${p.images.style} only as a style and mood reference; keep the cellar layout of image ${ref}.` : "",
    location: (p.location ?? "").replace(/_/g, " "),
    // Older placeholder names
    wood_sides: wood, wood_back: d(p.selections.woodBackId, wood), wood_ceiling: d(p.selections.woodCeilingId, wood),
    lighting: LIGHT[p.selections.lightColor ?? "warm"], display: "", door_count: doors === 2 ? "a pair of matching double doors" : "a single door",
  };
  const body = p.template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "").replace(/\n{3,}/g, "\n\n").replace(/^\s*\n/gm, "").trim();
  return `${body}\n\nRules:\n${fixedRules({ type: p.type, base, images: p.images }).map((r) => `- ${r}`).join("\n")}`;
}

