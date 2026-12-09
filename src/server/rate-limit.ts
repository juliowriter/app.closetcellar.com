import { pool } from "./db";

/**
 * Fixed-window counter in MariaDB. Returns true if under the limit (and counts the hit).
 * key example: "voice:ip:1.2.3.4"  window in seconds.
 */
export async function hit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const bucket = Math.floor(Date.now() / 1000 / windowSec);
  const k = `${key}:${bucket}`.slice(0, 191);
  await pool.query(
    `INSERT INTO rate_limits (rl_key, count, expires_at) VALUES (?, 1, UTC_TIMESTAMP() + INTERVAL ? SECOND)
     ON DUPLICATE KEY UPDATE count = count + 1`,
    [k, windowSec],
  );
  const [rows] = await pool.query("SELECT count FROM rate_limits WHERE rl_key = ?", [k]);
  const count = (rows as { count: number }[])[0]?.count ?? 0;
  return count <= limit;
}

export async function cleanupRateLimits() {
  await pool.query("DELETE FROM rate_limits WHERE expires_at < UTC_TIMESTAMP() LIMIT 5000");
}
