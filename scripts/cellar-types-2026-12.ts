/**
 * One-off (Dec 2026): 4 cellar types with reference photos, LED strips with a light color, new render prompt.
 * - --wipe-projects: deletes ALL projects, clients, quotes, renderings, photos and their files (test data only).
 * - Adds the 9 render reference photos from ./baseimages to the library (idempotent by title).
 * - Lighting: "Warm LED strips" → "LED strips"; puck and motion lights deactivated; every package uses LED strips.
 * - Settings: old size presets dropped (cellar types use defaults until edited); render prompt reset to the new default.
 * Run: npx tsx --env-file=.env scripts/cellar-types-2026-12.ts [--wipe-projects]
 */
import { readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db, pool } from "../src/server/db";
import { catalogItems, packages, referenceImages, settings } from "../src/server/db/schema";
import { putImage } from "../src/server/storage";
import { parseJson } from "../src/lib/json";
import { getSettings, saveSetting } from "../src/server/settings";
import { DEFAULT_PROMPT_TEMPLATE } from "../src/domain/prompt";
import { REFERENCES } from "./reference-data";
import type { PackageDefaults } from "../src/domain/types";

async function wipeProjects() {
  // Child rows first (no FK cascades are relied on).
  for (const t of ["messages_log", "notifications", "quote_events", "quotes", "renderings", "photos"]) {
    const [r] = await pool.query(`DELETE FROM ${t} WHERE project_id IS NOT NULL`);
    console.log(`${t}: ${(r as { affectedRows: number }).affectedRows} deleted`);
  }
  await pool.query("DELETE FROM jobs WHERE type IN ('render', 'digest')");
  await db.delete(referenceImages).where(isNotNull(referenceImages.sourceProjectId));
  const [p] = await pool.query("DELETE FROM projects");
  const [c] = await pool.query("DELETE FROM clients");
  await pool.query("DELETE FROM rate_limits WHERE rl_key LIKE 'web:%'");
  console.log(`projects: ${(p as { affectedRows: number }).affectedRows}, clients: ${(c as { affectedRows: number }).affectedRows} deleted`);
  const root = process.env.STORAGE_DIR || path.join(process.cwd(), "storage");
  for (const dir of ["photos", "renders"]) await rm(path.join(root, dir), { recursive: true, force: true });
  console.log("photo and render files deleted");
}

async function main() {
  if (process.argv.includes("--wipe-projects")) await wipeProjects();

  // Reference photos
  const dir = path.join(process.cwd(), "baseimages");
  const files = new Set(await readdir(dir));
  const have = new Set((await db.select({ title: referenceImages.title }).from(referenceImages)).map((r) => r.title));
  for (const r of REFERENCES) {
    if (have.has(r.title)) continue;
    if (!files.has(r.file)) { console.warn(`missing baseimages/${r.file}`); continue; }
    const img = await putImage("library", await readFile(path.join(dir, r.file)), { max: 2048, quality: 88, flatten: r.flatten });
    await db.insert(referenceImages).values({ title: r.title, fileKey: img.fileKey, thumbKey: img.thumbKey, kind: "concept", tags: r.tags });
    console.log(`reference added: ${r.title}`);
  }

  // Lighting: LED strips only
  const lights = await db.select().from(catalogItems).where(eq(catalogItems.type, "lighting"));
  const strip = lights.find((l) => l.name === "Warm LED strips" || l.name === "LED strips");
  if (strip) {
    await db.update(catalogItems).set({ name: "LED strips", renderDescription: "LED strip lighting along the ceiling edges", active: true }).where(eq(catalogItems.id, strip.id));
    const others = lights.filter((l) => l.id !== strip.id && l.active).map((l) => l.id);
    if (others.length) await db.update(catalogItems).set({ active: false }).where(and(eq(catalogItems.type, "lighting"), inArray(catalogItems.id, others)));
    for (const p of await db.select().from(packages)) {
      const d = parseJson<PackageDefaults>(p.defaults, { selections: {} });
      const { rackLayout: _r, ...sel } = d.selections ?? {};
      void _r;
      await db.update(packages).set({ defaults: { ...d, selections: { ...sel, lightingId: strip.id, lightColor: "warm" } } }).where(eq(packages.id, p.id));
    }
    console.log(`lighting: LED strips #${strip.id}; deactivated ${others.join(", ") || "none"}; packages updated`);
  } else console.warn("no LED strips item found");

  // Settings
  const [row] = await db.select().from(settings).where(eq(settings.key, "pricing"));
  const stored = parseJson<Record<string, unknown>>(row?.value, {});
  if ("sizePresets" in stored) {
    delete stored.sizePresets;
    await db.update(settings).set({ value: stored }).where(eq(settings.key, "pricing"));
    console.log("pricing: old size presets removed");
  }
  const { render } = await getSettings();
  await saveSetting("render", { ...render, promptTemplate: DEFAULT_PROMPT_TEMPLATE });
  console.log("render prompt reset to the new default");
}

main().then(() => pool.end()).catch((e) => { console.error(e); pool.end(); process.exit(1); });
