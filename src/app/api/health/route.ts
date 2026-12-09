import { pool } from "@/server/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await pool.query("SELECT 1");
    return Response.json({ ok: true, db: true, ts: new Date().toISOString() });
  } catch {
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
