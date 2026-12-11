/**
 * Closet Cellar worker: renders (Replicate) and notification digests.
 * Polls `jobs` every 2 s with SELECT … FOR UPDATE SKIP LOCKED.
 */
import { runDueJobs } from "./queue";
import "./handlers";
import { cleanupRateLimits } from "@/server/rate-limit";
import { pool } from "@/server/db";
import { sweepWaitingRenders } from "@/server/renders";

const TICK_MS = 2_000;
let stopping = false;
let running = false;
let lastCleanup = 0;
let lastSweep = 0;

async function tick() {
  if (running) return;
  running = true;
  try {
    const n = await runDueJobs();
    if (n) console.log(`[worker] ran ${n} job(s)`);
    if (Date.now() - lastSweep > 60_000) { lastSweep = Date.now(); await sweepWaitingRenders(); }
    if (Date.now() - lastCleanup > 3600_000) { lastCleanup = Date.now(); await cleanupRateLimits(); }
  } catch (err) {
    console.error("[worker] tick failed", err);
  } finally {
    running = false;
  }
}

async function main() {
  // Single worker: anything left 'running' was interrupted by a restart. Render jobs resume their Replicate prediction.
  await pool.query("UPDATE jobs SET status='pending' WHERE status='running'");
  console.log("[worker] started");
  const timer = setInterval(() => { if (!stopping) void tick(); }, TICK_MS);
  const stop = () => { stopping = true; clearInterval(timer); setTimeout(() => process.exit(0), 3000); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

void main();
