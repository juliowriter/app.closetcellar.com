/**
 * Hard email validation for self-service estimates. A port of Tayon's taylor.email.EmailValidation
 * (/srv/tayon/JavaApps/src/taylor/email/EmailValidation.java), same order and rules:
 *   1. typo domain (gmial.com → gmail.com) — rejected, with a suggestion
 *   2. disposable domain (data/disposable_domains.txt, same list as Tayon) — rejected
 *   3. cache of earlier failures (email_checks)
 *   4. syntax (Tayon's character whitelist) + RFC length limits
 *   5. MX record; suspicious MX hosts rejected
 *   6. Rexset mailbox check (check.rexset.com), fails open like Tayon
 * The pure parts are exported for tests; `checkEmail` does the network and cache work.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { resolveMx } from "node:dns/promises";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { emailChecks } from "./db/schema";

export type EmailReason = "typo" | "disposable" | "syntax" | "no_mx" | "suspicious_mx" | "undeliverable";
export type EmailResult = { ok: true; email: string } | { ok: false; reason: EmailReason; suggestion?: string };

// ---------- Pure rules (from Tayon) ----------

const REAL_PROVIDERS = new Set(["gmail.com", "hotmail.com", "hotmail.com.br", "outlook.com", "outlook.com.br", "yahoo.com", "yahoo.com.br", "icloud.com", "live.com", "aol.com", "bol.com.br", "uol.com.br", "terra.com.br"]);
const FUZZY: [string, number][] = [["gmail", 1], ["hotmail", 2], ["outlook", 2], ["yahoo", 1], ["icloud", 1]];
const PROTECTED_NAMES = new Set(["email", "ymail", "mail", "gmx", "cloud", "ucloud", "yopmail", "hotmart", "bmail", "fmail", "kmail", "xmail", "gail"]);
const NAME_ALIASES: Record<string, string> = { aol: "aol", a0l: "aol", bol: "bol", uol: "uol", live: "live", terra: "terra", "0utlook": "outlook", "0utl00k": "outlook", "g-mail": "gmail" };
const set = (s: string) => new Set(s.split(","));
const KNOWN_TYPOS: [Set<string>, string][] = [
  [set("aol.cm,a0l.com,aol.co"), "aol.com"],
  [set("gmail.cm,gmail.co,gmal.com,g-mail.com,gmaill.com"), "gmail.com"],
  [set("hotmail.cm,hoymail.com,homail.com,hotmai.com,hotmail.co,hotmal.com,hotmil.com,hotmain.com,hatmail.com,htomail.com"), "hotmail.com"],
  [set("yahoo.cm,yahoo.co,yaho.com,yaoo.com,yahooo.com,yhaoo.com,ayhoo.com,dyahoo.com,ahoo.com,yhoo.com,yahool.com,yahoomail.com,tyahoo.com,yahoo.net,yshoo.com,myshoo.com,yahho.com,yaqhoo.com,ayahoo.com,yah00.com,yohoo.com,olyahoo.com,yahaoo.com,yahioo.com,yahooc.com,yahopo.com,yajoo.com,yhool.com,yyahoo.com,yayoo.com,ysahoo.com,ywhoo.com,yaghoo.com,hahoo.com,qyahoo.com,yahoo0.com,yanoo.com,yaho0o.com,yahoom.com,youhoo.com,ytahoo.com,yahoo.org,yahoop.com,yhahoo.com,yzhoo.com,iyahoo.com,y7ahoo.com,yaboo.com,yajhoo.com,yaool.com,ydhoo.com,51yahoo.com,yafoo.com,yahgoo.com,yahoord.com,yhaooo.com,yhoo.net,yuhoo.com"), "yahoo.com"],
  [set("outlok.com,otlook.com,0utlook.com,0utl00k.com,outl00k.com,outlo0k.com,outl0ok.com,oulook.com"), "outlook.com"],
];
const SUSPICIOUS_MX = ["barracudanetworks", "junkemailfilter", "spamfighter.com", "mxguardian.net", "h-email.net", "park-mx.above.com", "invalid"];

/** Undo input noise: spaces, commas for dots, accents, doubled and edge dots. */
export function normalizeDomain(domain: string): string {
  let d = domain.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, "").replace(/,/g, ".");
  while (d.includes("..")) d = d.replace("..", ".");
  return d.replace(/^\.+|\.+$/g, "");
}

function damerauLevenshtein(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function fixSuffix(s: string): string | null {
  if (s === "") return "com";
  if (/^(com|con|cm|co|cim|col|cpm|vom|xom|om|cok|comn)\.?(br|bt|b|brr|br\.com)$/.test(s)) return "com.br";
  if (s === "com.com" || s === "com.co" || s === "co.com") return "com";
  if (/^(com[a-z]{0,2}|con|cm|co|cim|col|cpm|vom|xom|om|cok|ocm|cmo|comm?)$/.test(s)) return "com";
  return null;
}

function matchProvider(name: string): string | null {
  if (NAME_ALIASES[name]) return NAME_ALIASES[name];
  if (name.length < 4 || PROTECTED_NAMES.has(name)) return null;
  let best: string | null = null, bestDist = Infinity, tie = false;
  for (const [p, max] of FUZZY) {
    const dist = damerauLevenshtein(name, p);
    if (dist > max || (dist > 1 && name[0] !== p[0])) continue;
    if (dist < bestDist) { best = p; bestDist = dist; tie = false; } else if (dist === bestDist) tie = true;
  }
  return tie ? null : best;
}

function suggestDomain(domain: string): string {
  let name = domain, suffix = "";
  const dot = domain.indexOf(".");
  if (dot >= 0) { name = domain.slice(0, dot); suffix = domain.slice(dot + 1); }
  else if (domain.endsWith("combr") && domain.length > 5) { name = domain.slice(0, -5); suffix = "com.br"; }
  else if (domain.endsWith("com") && domain.length > 3) { name = domain.slice(0, -3); suffix = "com"; }
  const fixed = fixSuffix(suffix);
  if (fixed == null) return "";
  const provider = matchProvider(name);
  if (!provider) return "";
  let candidate = `${provider}.${fixed}`;
  if (!REAL_PROVIDERS.has(candidate) && fixed === "com.br") candidate = `${provider}.com`;
  return REAL_PROVIDERS.has(candidate) ? candidate : "";
}

/** The real provider domain a normalized domain was meant to be, the domain itself if it already is one, or "". */
export function correctDomain(domain: string): string {
  if (domain === "" || REAL_PROVIDERS.has(domain)) return domain;
  for (const [typos, real] of KNOWN_TYPOS) if (typos.has(domain)) return real;
  return suggestDomain(domain);
}

const domainOf = (email: string) => { const at = email.lastIndexOf("@"); return at >= 0 && at < email.length - 1 ? normalizeDomain(email.slice(at + 1)) : ""; };

export function isTypoDomain(domain: string): boolean {
  if (!domain) return false;
  const fixed = correctDomain(domain);
  return fixed !== "" && fixed !== domain;
}

/** "user@gmial.com" → "user@gmail.com", or "" when there is no confident suggestion. */
export function suggestion(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0 || at >= email.length - 1) return "";
  const user = email.slice(0, at).trim();
  const fixed = correctDomain(normalizeDomain(email.slice(at + 1)));
  return fixed && user && `${user}@${fixed}`.toLowerCase() !== email.toLowerCase() ? `${user}@${fixed}` : "";
}

let disposable: Set<string> | null = null;
function disposableDomains(): Set<string> {
  if (!disposable) {
    try {
      const file = path.join(/* turbopackIgnore: true */ process.cwd(), "data", "disposable_domains.txt");
      disposable = new Set(readFileSync(file, "utf8").split("\n").map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith("#")));
    } catch {
      console.error("email-check: data/disposable_domains.txt missing; disposable check disabled");
      disposable = new Set();
    }
  }
  return disposable;
}

/** The domain or any parent of it (x.mailinator.com) is a disposable-email service. */
export function isDisposableDomain(domain: string, list = disposableDomains()): boolean {
  let d = domain;
  while (d.indexOf(".") > 0) {
    if (list.has(d)) return true;
    d = d.slice(d.indexOf(".") + 1);
  }
  return false;
}

const LOCAL_OK = /^[a-z0-9.!#$%&'*+\-/=?^_`{|}~]+$/;
const DOMAIN_OK = /^[a-z0-9.-]+$/;

/** Tayon's syntax rules, plus RFC 5321 length limits. */
export function checkSyntax(raw: string): boolean {
  const e = raw.toLowerCase();
  const at = e.indexOf("@");
  if (!(at > 0 && e.indexOf(".") > 0 && !e.includes("..") && !e.includes("@-") && !e.includes(" ") && !e.endsWith(".") && !e.endsWith("-"))) return false;
  const local = e.slice(0, at), domain = e.slice(at + 1);
  if (e.length > 254 || local.length > 64 || !domain.includes(".")) return false;
  return LOCAL_OK.test(local) && DOMAIN_OK.test(domain);
}

export function isSuspiciousMx(host: string): boolean {
  const h = host.toLowerCase();
  if (h.includes("outlook.com") || h.includes("yahoo")) return false;
  return SUSPICIOUS_MX.some((s) => h.includes(s));
}

// ---------- Network checks ----------

export interface CheckDeps {
  mx?: (domain: string) => Promise<{ exchange: string; priority: number }[]>;
  rexset?: (email: string) => Promise<boolean | null>; // null = unknown (fail open)
  cache?: boolean;
}

async function mxLookup(domain: string) {
  return Promise.race([
    resolveMx(domain),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error("dns timeout")), 5000)),
  ]);
}

/** Rexset mailbox check: true deliverable, false not, null when the service can't say (fails open, like Tayon). */
async function rexsetDeliverable(email: string): Promise<boolean | null> {
  const key = process.env.REXSET_CHECK_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`https://check.rexset.com/checkemail.php?email=${encodeURIComponent(email)}`, {
      headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: { is_deliverable?: boolean } };
    return typeof body.data?.is_deliverable === "boolean" ? body.data.is_deliverable : null;
  } catch {
    return null;
  }
}

const CACHE_DAYS = 30;

export async function checkEmail(input: string, deps: CheckDeps = {}): Promise<EmailResult> {
  const email = input.trim().toLowerCase();
  const domain = domainOf(email);
  if (isTypoDomain(domain)) return { ok: false, reason: "typo", suggestion: suggestion(email) || undefined };
  if (domain && isDisposableDomain(domain)) return { ok: false, reason: "disposable" };
  if (!checkSyntax(email)) return { ok: false, reason: "syntax", suggestion: suggestion(email) || undefined };

  const useCache = deps.cache ?? true;
  if (useCache) {
    const [c] = await db.select().from(emailChecks).where(eq(emailChecks.email, email));
    if (c && Date.now() - c.checkedAt.getTime() < CACHE_DAYS * 86_400_000) return c.ok ? { ok: true, email } : { ok: false, reason: c.reason as EmailReason };
  }

  let result: EmailResult;
  try {
    const records = (await (deps.mx ?? mxLookup)(email.slice(email.indexOf("@") + 1))).sort((a, b) => a.priority - b.priority);
    if (!records.length || !records[0].exchange) result = { ok: false, reason: "no_mx" };
    else if (isSuspiciousMx(records[0].exchange)) result = { ok: false, reason: "suspicious_mx" };
    else result = (await (deps.rexset ?? rexsetDeliverable)(email)) === false ? { ok: false, reason: "undeliverable" } : { ok: true, email };
  } catch {
    result = { ok: false, reason: "no_mx" };
  }
  if (useCache) {
    const row = { ok: result.ok, reason: result.ok ? "" : result.reason, checkedAt: new Date() };
    await db.insert(emailChecks).values({ email, ...row }).onDuplicateKeyUpdate({ set: row });
  }
  return result;
}
