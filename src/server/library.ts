import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import { referenceImages } from "./db/schema";
import { parseJson } from "@/lib/json";
import type { RefTags } from "@/domain/types";

export async function listLibrary(activeOnly = true) {
  const rows = await db.select().from(referenceImages).where(activeOnly ? eq(referenceImages.active, true) : undefined).orderBy(desc(referenceImages.id));
  return rows.map((r) => ({ ...r, tags: parseJson<RefTags>(r.tags, {}) }));
}
