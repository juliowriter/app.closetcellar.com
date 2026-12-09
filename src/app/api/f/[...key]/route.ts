import { contentTypeFor, getObject, verifyFileSig } from "@/server/storage";

export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await ctx.params;
  const key = parts.map(decodeURIComponent).join("/");
  const s = new URL(req.url).searchParams.get("s");
  if (!verifyFileSig(key, s)) return new Response("Not found", { status: 404 });
  try {
    const data = await getObject(key);
    const dl = new URL(req.url).searchParams.get("dl");
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": contentTypeFor(key),
        "Cache-Control": "private, max-age=31536000, immutable",
        ...(dl ? { "Content-Disposition": `attachment; filename="${dl.replace(/[^\w.-]/g, "_")}"` } : {}),
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
