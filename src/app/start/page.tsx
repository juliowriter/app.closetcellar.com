import Image from "next/image";
import { headers } from "next/headers";
import { getSettings } from "@/server/settings";
import { listCatalog, listPackages } from "@/server/catalog";
import { fileUrl } from "@/server/storage";
import { cellarTypeThumbs } from "@/server/library";
import { quoteCopy } from "@/i18n/quote-copy";
import { WebEstimate, type WebItem, type WebPackage } from "@/components/web/web-estimate";
import type { Lang } from "@/domain/types";
import { GoogleTag } from "@/components/google-tag";

export const dynamic = "force-dynamic";
export const metadata = { title: "Design your Closet Cellar", robots: { index: true, follow: true } };

function pickLang(param: string | undefined, accept: string | null): Lang {
  if (param === "en" || param === "pt" || param === "es") return param;
  const a = (accept ?? "").toLowerCase();
  if (a.startsWith("pt")) return "pt";
  if (a.startsWith("es")) return "es";
  return "en";
}

/** Public self-service estimate. Only names, pictures and package copy reach the browser: no prices, costs or supplier data. */
export default async function StartPage({ searchParams }: { searchParams: Promise<{ lang?: string; s?: string }> }) {
  const sp = await searchParams;
  const lang = pickLang(sp.lang, (await headers()).get("accept-language"));
  const c = quoteCopy(lang);
  const [{ web, pricing }, rows, pkgs, thumbs] = await Promise.all([getSettings(), listCatalog({ activeOnly: true }), listPackages(true), cellarTypeThumbs()]);

  if (!web.enabled) {
    return <main className="mx-auto max-w-md p-10 text-center"><Image src="/logo.png" alt="Closet Cellar" width={180} height={86} className="mx-auto mb-6" /><p>{c.web.errors.closed}</p></main>;
  }

  const items: WebItem[] = rows
    .filter((r) => ["wood", "rack", "door", "display"].includes(r.type))
    .map((r) => ({
      id: r.id, type: r.type as WebItem["type"], name: r.name, thumb: r.images[0] ? fileUrl(r.images[0]) : null,
      climateReady: !!r.attrs.climateReady, rackType: r.attrs.rackType ?? null,
    }));
  const packages: WebPackage[] = pkgs.map((p) => {
    const copy = p.copy[lang] ?? p.copy.en;
    const d = p.defaults.selections ?? {};
    return {
      id: p.id, name: p.name, climate: p.climate, summary: copy?.summary ?? "", includes: copy?.includes ?? [],
      defaults: { woodId: d.woodSidesId ?? null, rackId: d.rackId ?? null, doorId: d.doorId ?? null, displayId: d.displayId ?? null, lightingId: d.lightingId ?? null, floor: d.floor ?? "none" },
    };
  });

  return (
    <main lang={lang} className="mx-auto max-w-3xl px-4 pb-16 pt-5">
      <header className="mb-5 flex items-center justify-between gap-4">
        <Image src="/logo.png" alt="Closet Cellar" width={150} height={72} priority />
        <nav className="flex gap-1 text-sm">
          {(["en", "pt", "es"] as const).map((l) => (
            <a key={l} href={`/start?lang=${l}${sp.s ? `&s=${encodeURIComponent(sp.s)}` : ""}`} className={l === lang ? "chip chip-on px-2.5 py-1" : "chip px-2.5 py-1"}>{l.toUpperCase()}</a>
          ))}
        </nav>
      </header>
      <WebEstimate lang={lang} sellerCode={sp.s ?? null} items={items} packages={packages} types={pricing.cellarTypes} thumbs={thumbs} />
      <GoogleTag />
    </main>
  );
}
