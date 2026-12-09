export const LOCALES = ["en", "pt", "es"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "cc_locale";
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", pt: "Português", es: "Español" };

export function resolveLocale(candidates: (string | null | undefined)[]): Locale {
  for (const c of candidates) {
    if (!c) continue;
    const base = c.toLowerCase().split(/[-_]/)[0];
    if ((LOCALES as readonly string[]).includes(base)) return base as Locale;
  }
  return "en";
}

export function parseAcceptLanguage(header: string | null): string[] {
  if (!header) return [];
  return header.split(",").map((part) => {
    const [tag, q] = part.trim().split(";q=");
    return { tag, q: q ? Number(q) : 1 };
  }).sort((a, b) => b.q - a.q).map((x) => x.tag);
}
