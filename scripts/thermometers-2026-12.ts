/**
 * One-off (Dec 2026): new thermometer models.
 * - Deactivates the old red/blue digit displays (kept for sent quotes).
 * - Adds placeholder thermometers (case color + shape; all battery, temperature + humidity).
 * - Package defaults: Display / Display Plus get a new one; Climate gets none (comes with the cooling system).
 * - Package "What's included" lines and the render template: exact-string replacements only, so admin edits are kept.
 * Idempotent. Run: npx tsx --env-file=.env scripts/thermometers-2026-12.ts
 */
import { and, eq, inArray } from "drizzle-orm";
import { db, pool } from "../src/server/db";
import { catalogItems, packages, settings } from "../src/server/db/schema";
import { parseJson } from "../src/lib/json";
import { THERMOMETERS, THERMO_COPY } from "./thermometer-data";
import type { PackageDefaults } from "../src/domain/types";

const OLD = ["Digital display — red digits", "Digital display — blue digits + humidity", "Battery display — red digits"];
const OLD_TEMPLATE_LINE = "Temperature display: {display}, mounted inside the cellar near the door, visible through the glass.\n";

async function main() {
  const off = await db.update(catalogItems).set({ active: false }).where(and(eq(catalogItems.type, "display"), inArray(catalogItems.name, OLD), eq(catalogItems.active, true)));
  console.log("old displays deactivated:", off[0].affectedRows);

  const existing = await db.select({ id: catalogItems.id, name: catalogItems.name }).from(catalogItems).where(eq(catalogItems.type, "display"));
  const ids = new Map(existing.map((e) => [e.name, e.id]));
  for (const [i, t] of THERMOMETERS.entries()) {
    if (ids.has(t.name)) continue;
    const [r] = await db.insert(catalogItems).values({
      type: "display", name: t.name, price: t.price, cost: t.cost, renderDescription: "", attrs: t.attrs, images: [], active: true, sort: 200 + i * 10, placeholder: true,
    }).$returningId();
    ids.set(t.name, r.id);
    console.log("added:", t.name);
  }

  const DEFAULT_FOR: Record<string, string | null> = { display: THERMOMETERS[0].name, display_plus: THERMOMETERS[2].name, climate: null };
  for (const p of await db.select().from(packages)) {
    const code = p.code as string;
    if (!(code in DEFAULT_FOR)) continue;
    const defaults = parseJson<PackageDefaults>(p.defaults, { selections: {} });
    const selections = { ...(defaults.selections ?? {}) };
    const target = DEFAULT_FOR[code];
    const cur = selections.displayId ?? null;
    // Only move defaults that still point at an old display (or any display on Climate).
    const oldIds = OLD.map((n) => ids.get(n));
    if (target === null ? cur !== null : cur === null || oldIds.includes(cur)) selections.displayId = target === null ? null : ids.get(target)!;

    const copy = parseJson<Record<string, { summary: string; includes: string[] }>>(p.copy, {});
    for (const [lang, map] of Object.entries(THERMO_COPY[code] ?? {})) {
      if (!copy[lang]) continue;
      copy[lang] = { ...copy[lang], includes: copy[lang].includes.map((s) => map[s] ?? s) };
    }
    await db.update(packages).set({ defaults: { ...defaults, selections }, copy }).where(eq(packages.id, p.id));
    console.log(`package ${code}: displayId=${selections.displayId ?? "none"}`);
  }

  const [row] = await db.select().from(settings).where(eq(settings.key, "render"));
  if (row) {
    const v = parseJson<Record<string, unknown>>(row.value, {});
    if (typeof v.promptTemplate === "string" && v.promptTemplate.includes(OLD_TEMPLATE_LINE)) {
      await db.update(settings).set({ value: { ...v, promptTemplate: v.promptTemplate.replace(OLD_TEMPLATE_LINE, "") } }).where(eq(settings.key, "render"));
      console.log("render template: removed thermometer line");
    } else console.log("render template: unchanged");
  }
}

main().then(() => pool.end(), (e) => { console.error(e); pool.end(); process.exit(1); });
