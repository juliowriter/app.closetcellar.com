"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getProjectByToken } from "../projects";
import { acceptQuote, applyClientChange } from "../quotes";
import { hit } from "../rate-limit";
import { requestMeta } from "../request";
import { publicQuote } from "@/domain/pricing";

const changeSchema = z.object({ kind: z.enum(["wood", "rack", "display", "door"]), itemId: z.number().int().positive() });

export async function clientChangeAction(token: string, change: z.infer<typeof changeSchema>) {
  const meta = await requestMeta();
  if (!(await hit(`qchg:ip:${meta.ip}`, 60, 3600)) || !(await hit(`qchg:t:${token}`, 80, 3600))) return { ok: false as const, error: "rate_limited" };
  const row = await getProjectByToken(token);
  if (!row) return { ok: false as const, error: "not_found" };
  try {
    const { result } = await applyClientChange(row.project, row.client, changeSchema.parse(change));
    revalidatePath(`/q/${token}`);
    return { ok: true as const, quote: publicQuote(result) };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "error" };
  }
}

export async function clientAcceptAction(token: string) {
  const meta = await requestMeta();
  if (!(await hit(`qacc:ip:${meta.ip}`, 10, 3600))) return { ok: false as const, error: "rate_limited" };
  const row = await getProjectByToken(token);
  if (!row) return { ok: false as const, error: "not_found" };
  try {
    await acceptQuote(row.project, row.client);
    revalidatePath(`/q/${token}`);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, error: e instanceof Error ? e.message : "error" };
  }
}
