/**
 * Seeds placeholder catalog, packages, settings and the reference library (from ./baseimages).
 * Idempotent: skips anything that already exists. Run: npm run seed
 * Every catalog item is flagged `placeholder` until the admin reviews its price.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, pool } from "../src/server/db";
import { catalogItems, packages, referenceImages, settings } from "../src/server/db/schema";
import { putImage } from "../src/server/storage";
import { DEFAULT_PRICING } from "../src/domain/pricing";
import { DEFAULT_RENDER } from "../src/server/settings";
import type { CatalogAttrs, CatalogType, PackageDefaults } from "../src/domain/types";

type Seed = { type: CatalogType; name: string; price: number; cost: number; render: string; attrs: CatalogAttrs };

const ITEMS: Seed[] = [
  // Wood: installed price per sq ft (material + labor)
  { type: "wood", name: "Reclaimed Barnwood", price: 16, cost: 7, render: "weathered gray-brown reclaimed barnwood plank laminate, horizontal planks", attrs: { colorFamily: "Rustic brown", supplier: "TBD", sku: "" } },
  { type: "wood", name: "Whitewashed Oak", price: 14, cost: 6, render: "light whitewashed oak plank laminate with subtle grain, vertical planks", attrs: { colorFamily: "Light", supplier: "TBD", sku: "" } },
  { type: "wood", name: "Honey Oak", price: 14, cost: 6, render: "warm honey-toned natural oak plank laminate", attrs: { colorFamily: "Warm", supplier: "TBD", sku: "" } },
  { type: "wood", name: "Dark Walnut", price: 16, cost: 7, render: "rich dark walnut plank laminate with deep brown tones", attrs: { colorFamily: "Dark", supplier: "TBD", sku: "" } },
  { type: "wood", name: "Driftwood Gray", price: 15, cost: 6.5, render: "light gray driftwood plank laminate, soft matte finish", attrs: { colorFamily: "Gray", supplier: "TBD", sku: "" } },
  // Racks: price per unit
  { type: "rack", name: "Peg rack — Matte Black", price: 120, cost: 55, render: "matte black wall-mounted metal peg wine racks, bottles held cork-forward in neat vertical columns", attrs: { rackType: "peg", finish: "Matte black", bottlesPerUnit: 9, unitWidthIn: 12, unitHeightIn: 30, depthIn: 10 } },
  { type: "rack", name: "Peg rack — Brushed Brass", price: 150, cost: 70, render: "brushed brass wall-mounted metal peg wine racks, bottles held cork-forward in neat vertical columns", attrs: { rackType: "peg", finish: "Brushed brass", bottlesPerUnit: 9, unitWidthIn: 12, unitHeightIn: 30, depthIn: 10 } },
  { type: "rack", name: "Peg rack — Chrome", price: 130, cost: 60, render: "polished chrome wall-mounted metal peg wine racks, bottles held cork-forward in neat vertical columns", attrs: { rackType: "peg", finish: "Chrome", bottlesPerUnit: 9, unitWidthIn: 12, unitHeightIn: 30, depthIn: 10 } },
  { type: "rack", name: "Label-forward rack — Matte Black", price: 180, cost: 85, render: "matte black label-forward wine racks showing bottles at a slight angle with labels facing out", attrs: { rackType: "label_forward", finish: "Matte black", bottlesPerUnit: 12, unitWidthIn: 24, unitHeightIn: 30, depthIn: 12 } },
  { type: "rack", name: "Wire rack — Matte Black", price: 95, cost: 40, render: "slim matte black wire wine racks holding bottles horizontally", attrs: { rackType: "wire", finish: "Matte black", bottlesPerUnit: 18, unitWidthIn: 24, unitHeightIn: 30, depthIn: 12 } },
  // Displays
  { type: "display", name: "Digital display — red digits", price: 149, cost: 60, render: "small black digital temperature display with red LED digits", attrs: { digitColor: "red", humidity: false, power: "plug" } },
  { type: "display", name: "Digital display — blue digits + humidity", price: 199, cost: 80, render: "small black digital temperature and humidity display with blue LED digits", attrs: { digitColor: "blue", humidity: true, power: "plug" } },
  { type: "display", name: "Battery display — red digits", price: 99, cost: 35, render: "compact battery-powered digital thermometer with red digits", attrs: { digitColor: "red", humidity: false, power: "battery" } },
  // Doors
  { type: "door", name: "Frameless clear glass door", price: 1200, cost: 650, render: "a single frameless clear tempered glass door with a long brushed-nickel vertical bar handle", attrs: { doorType: "glass", frameColor: "None", handle: "Brushed nickel bar", sizes: "24×80, 30×80, 32×80, 36×80", climateReady: false } },
  { type: "door", name: "Glass door — white frame", price: 1450, cost: 800, render: "a single clear glass door with a slim white painted frame and a long brushed-nickel vertical bar handle", attrs: { doorType: "glass", frameColor: "White", handle: "Brushed nickel bar", sizes: "24×80, 30×80, 32×80, 36×80", climateReady: false } },
  { type: "door", name: "Glass door — black frame", price: 1650, cost: 900, render: "a single clear glass door with a slim matte black metal frame and a long matte black vertical bar handle", attrs: { doorType: "glass", frameColor: "Black", handle: "Matte black bar", sizes: "24×80, 30×80, 32×80, 36×80", climateReady: false } },
  { type: "door", name: "Insulated glass door — black frame", price: 2400, cost: 1350, render: "a single insulated double-pane glass door with a slim matte black frame, perimeter seal and a long matte black vertical bar handle", attrs: { doorType: "insulated_glass", frameColor: "Black", handle: "Matte black bar", sizes: "30×80, 32×80, 36×80", climateReady: true } },
  // Lighting
  { type: "lighting", name: "Warm LED strips", price: 180, cost: 60, render: "warm white LED strip lighting along the ceiling edges and behind the racks, glowing softly", attrs: { lightType: "led_strip" } },
  { type: "lighting", name: "LED puck lights", price: 220, cost: 80, render: "recessed warm LED puck lights in the ceiling casting soft pools of light", attrs: { lightType: "puck" } },
  { type: "lighting", name: "Rechargeable motion lights", price: 90, cost: 30, render: "small rechargeable motion-sensor LED lights mounted under the top of the racks", attrs: { lightType: "motion" } },
  // Cooling units
  { type: "cooling", name: "Compact cooling unit (up to 100 cu ft)", price: 2200, cost: 1400, render: "compact wine cooling unit", attrs: { maxCuFt: 100, needsElectrician: false } },
  { type: "cooling", name: "Through-wall cooling unit (up to 250 cu ft)", price: 2900, cost: 1900, render: "through-wall wine cooling unit", attrs: { maxCuFt: 250, needsElectrician: true } },
  { type: "cooling", name: "Ducted split cooling unit (up to 500 cu ft)", price: 4200, cost: 2900, render: "ducted split wine cooling system with a discreet grille", attrs: { maxCuFt: 500, needsElectrician: true } },
  // Add-ons and services
  { type: "addon", name: "Flat floor", price: 18, cost: 8, render: "", attrs: { basis: "sqft", code: "floor_flat" } },
  { type: "addon", name: "Elevated floor", price: 35, cost: 16, render: "", attrs: { basis: "sqft", code: "floor_elevated", platformHeightIn: 4 } },
  { type: "addon", name: "Insulation and vapor barrier", price: 6, cost: 2.5, render: "", attrs: { basis: "sqft", code: "insulation" } },
  { type: "addon", name: "Electrician", price: 110, cost: 85, render: "", attrs: { basis: "hour", code: "electrician", defaultQty: 3 } },
  { type: "addon", name: "Shelf removal", price: 150, cost: 40, render: "", attrs: { basis: "flat", code: "shelf_removal" } },
  { type: "addon", name: "Crown molding at the door", price: 250, cost: 90, render: "", attrs: { basis: "flat", code: "" } },
  { type: "addon", name: "Debris haul-away", price: 75, cost: 25, render: "", attrs: { basis: "flat", code: "" } },
];

const PKG_COPY = {
  display: {
    en: { summary: "Show off your wine behind glass. Best for bottles you'll open within months.", includes: ["Wood laminate on side walls, back wall and ceiling", "Wall-mounted wine racks on both sides", "Glass door", "Digital temperature display", "LED lighting", "Installation and clean-up"] },
    pt: { summary: "Exponha seus vinhos atrás do vidro. Ideal para garrafas que você vai abrir em alguns meses.", includes: ["Laminado de madeira nas laterais, fundo e teto", "Racks de vinho nas duas laterais", "Porta de vidro", "Display digital de temperatura", "Iluminação LED", "Instalação e limpeza"] },
    es: { summary: "Exhibe tus vinos detrás del vidrio. Ideal para botellas que abrirás en unos meses.", includes: ["Laminado de madera en laterales, fondo y techo", "Racks de vino en ambos lados", "Puerta de vidrio", "Pantalla digital de temperatura", "Iluminación LED", "Instalación y limpieza"] },
  },
  display_plus: {
    en: { summary: "More bottles and a richer look: racks on three walls and premium finishes.", includes: ["Everything in Display", "Racks on both sides and the back wall", "Framed glass door", "Temperature and humidity display", "Upgraded lighting"] },
    pt: { summary: "Mais garrafas e acabamento mais rico: racks em três paredes e acabamentos premium.", includes: ["Tudo do Display", "Racks nas laterais e na parede do fundo", "Porta de vidro com caixilho", "Display de temperatura e umidade", "Iluminação superior"] },
    es: { summary: "Más botellas y un acabado más rico: racks en tres paredes y acabados premium.", includes: ["Todo lo de Display", "Racks en los lados y la pared del fondo", "Puerta de vidrio con marco", "Pantalla de temperatura y humedad", "Iluminación mejorada"] },
  },
  climate: {
    en: { summary: "A true cellar: cooling, insulation and a sealed door keep temperature and humidity steady for long aging.", includes: ["Everything in Display Plus", "Cooling unit sized to your closet", "Insulation and vapor barrier on walls and ceiling", "Insulated, sealed glass door", "Temperature and humidity display"] },
    pt: { summary: "Uma adega de verdade: climatização, isolamento e porta vedada mantêm temperatura e umidade estáveis para envelhecer o vinho.", includes: ["Tudo do Display Plus", "Climatizador dimensionado para o seu closet", "Isolamento e barreira de vapor em paredes e teto", "Porta de vidro isolada e vedada", "Display de temperatura e umidade"] },
    es: { summary: "Una cava de verdad: enfriamiento, aislamiento y puerta sellada mantienen temperatura y humedad estables para añejar el vino.", includes: ["Todo lo de Display Plus", "Unidad de enfriamiento según tu clóset", "Aislamiento y barrera de vapor en paredes y techo", "Puerta de vidrio aislada y sellada", "Pantalla de temperatura y humedad"] },
  },
};

const LIBRARY: { file: string; title: string; location: string; wood: string; finish: string; pkg: string }[] = [
  { file: "hallwaycellar2.png", title: "Hallway closet cellar", location: "hallway", wood: "Driftwood Gray", finish: "Matte black", pkg: "display" },
  { file: "bigcellar2.png", title: "Walk-in cellar off the dining area", location: "dining", wood: "Reclaimed Barnwood", finish: "Matte black", pkg: "display_plus" },
  { file: "dineroomwide.png", title: "Dining room cellar", location: "dining", wood: "Whitewashed Oak", finish: "Matte black", pkg: "display" },
  { file: "dineroomwide2.png", title: "Dining room cellar, wide view", location: "dining", wood: "Whitewashed Oak", finish: "Matte black", pkg: "display" },
  { file: "gameroomcellar.png", title: "Game room cellar", location: "game_room", wood: "Reclaimed Barnwood", finish: "Matte black", pkg: "display_plus" },
  { file: "kitchenwideview.png", title: "Kitchen pantry cellar", location: "pantry", wood: "Honey Oak", finish: "Matte black", pkg: "display_plus" },
  { file: "livingroomcellar2.png", title: "Living room cellar", location: "foyer", wood: "Whitewashed Oak", finish: "Matte black", pkg: "display" },
  { file: "staircasecellar.png", title: "Under-stairs cellar", location: "under_stairs", wood: "Dark Walnut", finish: "Matte black", pkg: "display_plus" },
];

async function main() {
  // Settings
  for (const [key, value] of [["pricing", DEFAULT_PRICING], ["render", DEFAULT_RENDER]] as const) {
    const [row] = await db.select().from(settings).where(eq(settings.key, key));
    if (!row) { await db.insert(settings).values({ key, value }); console.log(`settings: ${key}`); }
  }

  // Catalog
  const existing = await db.select({ id: catalogItems.id, name: catalogItems.name, type: catalogItems.type }).from(catalogItems);
  const ids = new Map(existing.map((e) => [`${e.type}:${e.name}`, e.id]));
  let sort = 0;
  for (const it of ITEMS) {
    sort += 10;
    const k = `${it.type}:${it.name}`;
    if (ids.has(k)) continue;
    const [r] = await db.insert(catalogItems).values({
      type: it.type, name: it.name, price: it.price, cost: it.cost, renderDescription: it.render, attrs: it.attrs, images: [], active: true, sort, placeholder: true,
    }).$returningId();
    ids.set(k, r.id);
    console.log(`catalog: ${k}`);
  }
  const id = (type: CatalogType, name: string) => ids.get(`${type}:${name}`) ?? null;

  // Packages
  const PKGS: { code: keyof typeof PKG_COPY; name: string; min: number; climate: boolean; days: string; defaults: PackageDefaults }[] = [
    { code: "display", name: "Display", min: 2999, climate: false, days: "1–2", defaults: { selections: {
      woodSidesId: id("wood", "Whitewashed Oak"), woodBackId: id("wood", "Whitewashed Oak"), woodCeilingId: id("wood", "Whitewashed Oak"),
      rackId: id("rack", "Peg rack — Matte Black"), rackLayout: "sides", doorId: id("door", "Frameless clear glass door"),
      displayId: id("display", "Digital display — red digits"), lightingId: id("lighting", "Warm LED strips"), floor: "none", coolingId: null,
    } } },
    { code: "display_plus", name: "Display Plus", min: 4499, climate: false, days: "2–3", defaults: { selections: {
      woodSidesId: id("wood", "Honey Oak"), woodBackId: id("wood", "Honey Oak"), woodCeilingId: id("wood", "Honey Oak"),
      rackId: id("rack", "Peg rack — Matte Black"), rackLayout: "sides_back", doorId: id("door", "Glass door — black frame"),
      displayId: id("display", "Digital display — blue digits + humidity"), lightingId: id("lighting", "Warm LED strips"), floor: "flat", coolingId: null,
    } } },
    { code: "climate", name: "Climate Cellar", min: 7999, climate: true, days: "3–5", defaults: { includeCodes: ["insulation"], selections: {
      woodSidesId: id("wood", "Dark Walnut"), woodBackId: id("wood", "Dark Walnut"), woodCeilingId: id("wood", "Dark Walnut"),
      rackId: id("rack", "Peg rack — Matte Black"), rackLayout: "sides_back", doorId: id("door", "Insulated glass door — black frame"),
      displayId: id("display", "Digital display — blue digits + humidity"), lightingId: id("lighting", "Warm LED strips"), floor: "flat", coolingId: null,
    } } },
  ];
  for (const [i, p] of PKGS.entries()) {
    const [row] = await db.select().from(packages).where(eq(packages.code, p.code));
    if (row) continue;
    await db.insert(packages).values({ code: p.code, name: p.name, copy: PKG_COPY[p.code], climate: p.climate, minPrice: p.min, defaults: p.defaults, installDays: p.days, sort: i * 10 });
    console.log(`package: ${p.code}`);
  }

  // Reference library from baseimages
  const dir = path.join(process.cwd(), "baseimages");
  const files = new Set(await readdir(dir).catch(() => [] as string[]));
  const have = await db.select({ title: referenceImages.title }).from(referenceImages);
  for (const l of LIBRARY) {
    if (!files.has(l.file) || have.some((h) => h.title === l.title)) continue;
    const img = await putImage("library", await readFile(path.join(dir, l.file)), { max: 2048, quality: 88 });
    await db.insert(referenceImages).values({
      title: l.title, fileKey: img.fileKey, thumbKey: img.thumbKey, kind: "concept",
      tags: { location: l.location, woodId: id("wood", l.wood), rackFinish: l.finish, packageCode: l.pkg },
    });
    console.log(`library: ${l.file}`);
  }
  await pool.end();
}

main().catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
