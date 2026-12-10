/**
 * One-off (Dec 2026): self-service estimates and render pairs.
 * - Render template: the fixed photo opening becomes {base} and the door line gains {door_count},
 *   exact-string replacements only, so admin edits are kept (buildPrompt also adapts old templates).
 * - Render "max per project" now counts pairs: 5 images → 2 pairs (only if still 5).
 * - Web estimate leads go to the first active admin, unless an owner is already set.
 * Idempotent. Run: npx tsx --env-file=.env scripts/web-estimates-2026-12.ts
 */
import { and, asc, eq } from "drizzle-orm";
import { db, pool } from "../src/server/db";
import { users } from "../src/server/db/schema";
import { getSettings, saveSetting } from "../src/server/settings";
import { LEGACY_TEMPLATE_DOOR_LINE, LEGACY_TEMPLATE_OPENING } from "../src/domain/prompt";

async function main() {
  const { render, web } = await getSettings();
  let tpl = render.promptTemplate;
  if (tpl.includes(LEGACY_TEMPLATE_OPENING)) tpl = tpl.replace(LEGACY_TEMPLATE_OPENING, "{base}");
  if (tpl.includes(LEGACY_TEMPLATE_DOOR_LINE)) tpl = tpl.replace(LEGACY_TEMPLATE_DOOR_LINE, "Door: {door_count}, {door}, shown {door_state}.");
  const maxPerProject = render.maxPerProject === 5 ? 2 : render.maxPerProject;
  await saveSetting("render", { ...render, promptTemplate: tpl, maxPerProject });
  console.log("template updated:", tpl !== render.promptTemplate, "· pairs per project:", maxPerProject);

  if (!web.leadOwnerUserId) {
    const [admin] = await db.select({ id: users.id, email: users.email }).from(users)
      .where(and(eq(users.role, "admin"), eq(users.active, true))).orderBy(asc(users.id)).limit(1);
    await saveSetting("web", { ...web, leadOwnerUserId: admin?.id ?? null });
    console.log("web lead owner:", admin?.email ?? "(none)");
  } else console.log("web lead owner already set:", web.leadOwnerUserId);
}

main().then(() => pool.end()).catch((e) => { console.error(e); pool.end(); process.exit(1); });
