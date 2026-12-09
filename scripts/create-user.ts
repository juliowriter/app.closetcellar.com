/**
 * Create a user and email them a set-password link (no password ever typed in the shell).
 *   npm run user:create -- --email someone@example.com --name "Full Name" [--role admin|seller] [--locale en|pt|es] [--print-link]
 * --print-link prints the link instead of emailing it.
 */
import { eq } from "drizzle-orm";
import { db, pool } from "../src/server/db";
import { users } from "../src/server/db/schema";
import { createPasswordLink, sendPasswordEmail } from "../src/server/auth/tokens";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  const role = (arg("role") ?? "seller") as "admin" | "seller";
  const locale = (arg("locale") ?? "en") as "en" | "pt" | "es";
  if (!email || !name || !["admin", "seller"].includes(role) || !["en", "pt", "es"].includes(locale)) {
    console.error('Usage: npm run user:create -- --email a@b.com --name "Name" [--role admin|seller] [--locale en|pt|es] [--print-link]');
    process.exit(1);
  }
  let [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u) {
    await db.insert(users).values({ email, name, role, locale, active: true });
    [u] = await db.select().from(users).where(eq(users.email, email));
    console.log(`Created ${role} ${email}`);
  } else {
    await db.update(users).set({ role, active: true }).where(eq(users.id, u.id));
    console.log(`User exists; role set to ${role}`);
  }
  const purpose = u.passwordHash ? "reset" : "invite";
  if (process.argv.includes("--print-link")) {
    console.log(`Set-password link (valid ${purpose === "invite" ? "7 days" : "1 hour"}): ${await createPasswordLink(u.id, purpose)}`);
  } else {
    const r = await sendPasswordEmail(u, purpose);
    console.log(r.ok ? `Emailed a set-password link to ${email}` : `Email failed: ${r.error}`);
  }
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
