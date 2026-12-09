import { headers } from "next/headers";

export async function requestMeta() {
  const h = await headers();
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
  return { ip, ua: h.get("user-agent") || "" };
}
