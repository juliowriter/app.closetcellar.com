import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import { referenceImages } from "./db/schema";
import { parseJson } from "@/lib/json";
import type { CellarType, RefTags } from "@/domain/types";
import { fileUrl } from "./storage";

export async function listLibrary(activeOnly = true) {
  const rows = await db.select().from(referenceImages).where(activeOnly ? eq(referenceImages.active, true) : undefined).orderBy(desc(referenceImages.id));
  return rows.map((r) => ({ ...r, tags: parseJson<RefTags>(r.tags, {}) }));
}

/** Style/inspiration images for sellers (render references and the cooling unit photo are hidden). */
export async function listStyleLibrary() {
  return (await listLibrary(true)).filter((r) => !r.tags.template && !r.tags.role);
}

/**
 * Reference photo of the cellar type for a door state (the base of every rendering).
 * Exact match, else the same type with the other door state; none → the render can't be made.
 */
export async function pickTemplate(o: { type: string; doorState: "closed" | "open" }) {
  const refs = (await listLibrary(true)).filter((r) => r.tags.template && r.tags.size === o.type);
  return refs.find((r) => (r.tags.doorState ?? "closed") === o.doorState) ?? refs[0] ?? null;
}

/** Reference photo of the cooling unit (Climate renders). */
export async function pickCoolingRef() {
  return (await listLibrary(true)).find((r) => r.tags.role === "cooling") ?? null;
}

/** Door-closed reference photo per cellar type (thumbnails for the type picker). */
export async function cellarTypeThumbs(): Promise<Partial<Record<CellarType, string>>> {
  const refs = (await listLibrary(true)).filter((r) => r.tags.template && r.tags.size);
  const out: Partial<Record<CellarType, string>> = {};
  for (const r of refs.sort((a) => ((a.tags.doorState ?? "closed") === "closed" ? 1 : -1))) out[r.tags.size!] = fileUrl(r.thumbKey);
  return out;
}
