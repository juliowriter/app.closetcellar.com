/** Public: is the self-service estimate's rendering finished? Used by the progress screen; returns nothing else. */
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/server/db";
import { renderings } from "@/server/db/schema";
import { getProjectByToken } from "@/server/projects";
import { hit } from "@/server/rate-limit";
import { requestMeta } from "@/server/request";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { ip } = await requestMeta();
  if (!(await hit(`q:status:${ip}`, 600, 3600))) return Response.json({ ready: true }, { status: 429 });
  const found = await getProjectByToken((await params).token);
  if (!found) return Response.json({ ready: true }, { status: 404 });
  const busy = await db.select({ id: renderings.id }).from(renderings)
    .where(and(eq(renderings.projectId, found.project.id), isNull(renderings.deletedAt), inArray(renderings.status, ["queued", "running"]))).limit(1);
  return Response.json({ ready: busy.length === 0 }, { headers: { "Cache-Control": "no-store" } });
}
