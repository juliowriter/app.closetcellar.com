export function money(n: number | null | undefined, locale = "en", cents = false) {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : locale === "es" ? "es-US" : "en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0,
  }).format(v);
}

export function num(n: number | null | undefined, locale = "en", digits = 1) {
  return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : locale === "es" ? "es-US" : "en-US", { maximumFractionDigits: digits }).format(Number(n ?? 0));
}

export function dateFmt(d: Date | string | null | undefined, locale = "en") {
  if (!d) return "";
  return new Intl.DateTimeFormat(locale === "pt" ? "pt-BR" : locale === "es" ? "es-US" : "en-US", { dateStyle: "medium", timeZone: "America/New_York" }).format(new Date(d));
}

export function quoteNumber(projectId: number, version: number, createdAt?: Date) {
  const y = (createdAt ?? new Date()).getFullYear();
  return `CC-${y}-${String(projectId).padStart(4, "0")}${version > 1 ? `-v${version}` : ""}`;
}

/** Digits only for wa.me links; US numbers without country code get +1. */
export function waNumber(phone: string | null | undefined) {
  const d = (phone ?? "").replace(/\D/g, "");
  if (!d) return "";
  return d.length === 10 ? `1${d}` : d;
}
