import { inArray } from "drizzle-orm";
import { db } from "./db";
import { settings } from "./db/schema";
import { DEFAULT_PRICING } from "@/domain/pricing";
import { DEFAULT_PROMPT_TEMPLATE } from "@/domain/prompt";
import type { PricingSettings, CellarType } from "@/domain/types";

/** "closed" = door closed only; "pair" = door closed, then door open made from it. */
export type RenderImages = "pair" | "closed";
export const imagesPerSet = (m: RenderImages) => (m === "closed" ? 1 : 2);

export interface RenderSettings {
  model: string;
  /** Extra model inputs (quality, output_format …). prompt / input_images / aspect_ratio are set by the app. */
  params: Record<string, unknown>;
  /** Estimated cost per image in USD, used when Replicate doesn't report one. */
  costPerImageUsd: number;
  monthlyCapUsd: number;
  /** Renderings per project (each is door closed, or door closed + door open). */
  maxPerProject: number;
  /** Images per rendering: seller quotes and public estimates. */
  sellerImages: RenderImages;
  webImages: RenderImages;
  promptTemplate: string;
  labelText: string;
}

export const DEFAULT_RENDER: RenderSettings = {
  model: "openai/gpt-image-2.6-sunburst",
  params: { quality: "high", output_format: "jpeg", moderation: "low" },
  costPerImageUsd: 0.25,
  monthlyCapUsd: 100,
  maxPerProject: 2,
  sellerImages: "pair",
  webImages: "closed",
  promptTemplate: DEFAULT_PROMPT_TEMPLATE,
  labelText: "Concept rendering",
};

/** Self-service estimates (/start). */
export interface WebSettings {
  enabled: boolean;
  /** Owner of web leads when the link has no seller code. */
  leadOwnerUserId: number | null;
  maxEstimatesPerIpPerDay: number;
  /** Rendering pairs one email address can trigger in 30 days. */
  maxRenderPairsPerEmail30d: number;
}

export const DEFAULT_WEB: WebSettings = { enabled: true, leadOwnerUserId: null, maxEstimatesPerIpPerDay: 3, maxRenderPairsPerEmail30d: 1 };

export interface AppSettings { pricing: PricingSettings; render: RenderSettings; web: WebSettings }

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(settings).where(inArray(settings.key, ["pricing", "render", "web"]));
  const val = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return (typeof v === "string" ? JSON.parse(v) : v) ?? {};
  };
  const pricing: PricingSettings = { ...DEFAULT_PRICING, ...val("pricing") };
  // Each size preset falls back to its default (older rows have none).
  pricing.cellarTypes = Object.fromEntries(Object.entries(DEFAULT_PRICING.cellarTypes).map(([k, d]) => [k, { ...d, ...(pricing.cellarTypes?.[k as CellarType] ?? {}) }])) as PricingSettings["cellarTypes"];
  return {
    pricing,
    render: { ...DEFAULT_RENDER, ...val("render") },
    web: { ...DEFAULT_WEB, ...val("web") },
  };
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
}
