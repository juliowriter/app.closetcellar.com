import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import { referenceImages } from "./db/schema";
import { parseJson } from "@/lib/json";
import type { RefTags } from "@/domain/types";

export async function listLibrary(activeOnly = true) {
  const rows = await db.select().from(referenceImages).where(activeOnly ? eq(referenceImages.active, true) : undefined).orderBy(desc(referenceImages.id));
  return rows.map((r) => ({ ...r, tags: parseJson<RefTags>(r.tags, {}) }));
}

/**
 * Base image for renderings when a project has no closet photo.
 * Prefers active images marked as templates: same size, then same location, then any template;
 * with no templates marked, any active library image.
 */
export async function pickTemplate(o: { size?: string; location?: string }) {
  const all = await listLibrary(true);
  if (!all.length) return null;
  const templates = all.filter((r) => r.tags.template);
  const pool = templates.length ? templates : all;
  return pool.find((r) => o.size && r.tags.size === o.size)
    ?? pool.find((r) => o.location && r.tags.location === o.location)
    ?? pool[0];
}
