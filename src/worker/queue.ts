import { pool } from "@/server/db";
import type { RowDataPacket, ResultSetHeader } from "mysql2";

export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;
const handlers = new Map<string, JobHandler>();

export function registerHandler(type: string, fn: JobHandler) {
  handlers.set(type, fn);
}

/** Enqueue a job. dedupeKey makes scheduling idempotent. */
export async function enqueue(type: string, payload: object, runAt = new Date(), dedupeKey?: string) {
  await pool.query(
    "INSERT IGNORE INTO jobs (type, payload, run_at, dedupe_key) VALUES (?, ?, ?, ?)",
    [type, JSON.stringify(payload), runAt, dedupeKey ?? null],
  );
}

const MAX_CONCURRENT = 8;
const MAX_ATTEMPTS = 3;
let inflight = 0;

/** Claims due jobs and starts them concurrently without waiting (renders take 30–120 s each). */
export async function runDueJobs(): Promise<number> {
  const room = MAX_CONCURRENT - inflight;
  if (room <= 0) return 0;
  const conn = await pool.getConnection();
  let claimed: RowDataPacket[] = [];
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT id, type, payload, attempts FROM jobs
       WHERE status = 'pending' AND run_at <= UTC_TIMESTAMP()
       ORDER BY run_at LIMIT ? FOR UPDATE SKIP LOCKED`,
      [room],
    );
    claimed = rows;
    if (rows.length) {
      await conn.query<ResultSetHeader>(
        "UPDATE jobs SET status='running', locked_until = UTC_TIMESTAMP() + INTERVAL 15 MINUTE WHERE id IN (?)",
        [rows.map((r) => r.id)],
      );
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  for (const job of claimed) {
    inflight++;
    void runJob(job).finally(() => { inflight--; });
  }
  // Recover jobs stuck in 'running' (crashed worker)
  await pool.query("UPDATE jobs SET status='pending' WHERE status='running' AND locked_until < UTC_TIMESTAMP()");
  return claimed.length;
}

export const inflightJobs = () => inflight;

async function runJob(job: RowDataPacket) {
  const fn = handlers.get(job.type);
  try {
      if (!fn) throw new Error(`no handler for ${job.type}`);
      const payload = typeof job.payload === "string" ? JSON.parse(job.payload) : job.payload;
      await fn({ ...payload, _attempt: Number(job.attempts) + 1, _maxAttempts: MAX_ATTEMPTS });
      await pool.query("UPDATE jobs SET status='done', attempts=attempts+1 WHERE id=?", [job.id]);
    } catch (err) {
      console.error(`[worker] job ${job.id} (${job.type}) failed`, err);
      const attempts = Number(job.attempts) + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      await pool.query(
        `UPDATE jobs SET status=?, attempts=?, last_error=?, run_at = UTC_TIMESTAMP() + INTERVAL ? SECOND WHERE id=?`,
        [failed ? "failed" : "pending", attempts, String(err).slice(0, 2000), 20 * 2 ** attempts, job.id],
      );
    }
}
