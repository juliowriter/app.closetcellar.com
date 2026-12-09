import { inArray } from "drizzle-orm";
import { db } from "./db";
import { settings } from "./db/schema";
import { DEFAULT_PRICING } from "@/domain/pricing";
import { DEFAULT_PROMPT_TEMPLATE } from "@/domain/prompt";
import type { PricingSettings } from "@/domain/types";

export interface RenderSettings {
  model: string;
  /** Extra model inputs (quality, output_format …). prompt / input_images / aspect_ratio are set by the app. */
  params: Record<string, unknown>;
  /** Estimated cost per image in USD, used when Replicate doesn't report one. */
  costPerImageUsd: number;
  monthlyCapUsd: number;
  maxPerProject: number;
  promptTemplate: string;
  labelText: string;
}

export const DEFAULT_RENDER: RenderSettings = {
  model: "openai/gpt-image-2.6-sunburst",
  params: { quality: "high", output_format: "jpeg", moderation: "low" },
  costPerImageUsd: 0.25,
  monthlyCapUsd: 100,
  maxPerProject: 5,
  promptTemplate: DEFAULT_PROMPT_TEMPLATE,
  labelText: "Concept rendering",
};

export interface AppSettings { pricing: PricingSettings; render: RenderSettings }

export async function getSettings(): Promise<AppSettings> {
  const rows = await db.select().from(settings).where(inArray(settings.key, ["pricing", "render"]));
  const val = (k: string) => {
    const v = rows.find((r) => r.key === k)?.value;
    return (typeof v === "string" ? JSON.parse(v) : v) ?? {};
  };
  return {
    pricing: { ...DEFAULT_PRICING, ...val("pricing") },
    render: { ...DEFAULT_RENDER, ...val("render") },
  };
}

export async function saveSetting<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
  await db.insert(settings).values({ key, value }).onDuplicateKeyUpdate({ set: { value } });
}
