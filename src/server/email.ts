import { db } from "./db";
import { messagesLog } from "./db/schema";

export interface SendResult { ok: boolean; error?: string }

/** Send through Rexset (sales@closetcellar.com). MESSAGING_MODE=stub only logs. */
export async function sendEmail(to: string, subject: string, html: string, projectId?: number): Promise<SendResult> {
  const from = process.env.EMAIL_FROM || "Closet Cellar <sales@closetcellar.com>";
  const m = from.match(/^(.*)<(.+)>$/);
  let res: SendResult;
  if (process.env.MESSAGING_MODE === "stub") {
    console.log(`[email:stub] to=${to} subject=${subject}`);
    res = { ok: true };
  } else {
    try {
      const r = await fetch("https://send.rexset.com/send.php", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": process.env.REXSET_API_KEY || "" },
        body: JSON.stringify({ from: m ? m[2].trim() : from, from_name: m ? m[1].trim() : "Closet Cellar", to, subject, body: html, is_html: true }),
        signal: AbortSignal.timeout(15_000),
      });
      res = r.ok ? { ok: true } : { ok: false, error: `rexset ${r.status}: ${(await r.text()).slice(0, 300)}` };
    } catch (e) {
      res = { ok: false, error: `rexset ${e instanceof Error ? e.message : String(e)}` };
    }
  }
  await db.insert(messagesLog).values({
    channel: "email", toAddr: to.slice(0, 190), subject: subject.slice(0, 255), status: res.ok ? (process.env.MESSAGING_MODE === "stub" ? "stub" : "sent") : "failed",
    error: res.error ?? null, projectId: projectId ?? null,
  }).catch(() => {});
  return res;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded email shell. `body` is trusted HTML built by us; pass user text through esc(). */
export function emailLayout(body: string, cta?: { href: string; label: string }) {
  const base = process.env.APP_URL || "";
  return `<!doctype html><html><body style="margin:0;background:#f6f1ec;font-family:Georgia,'Times New Roman',serif;color:#2b1a1f">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<img src="${base}/logo.png" alt="Closet Cellar" width="160" style="display:block;margin:0 0 20px">
<div style="background:#fff;border-radius:14px;padding:24px;font-family:system-ui,Arial,sans-serif;font-size:15px;line-height:1.55">${body}
${cta ? `<p style="margin:24px 0 4px"><a href="${esc(cta.href)}" style="background:#7b1c2e;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:600">${esc(cta.label)}</a></p>` : ""}
</div><p style="font-family:system-ui,Arial,sans-serif;font-size:12px;color:#8a7a7d;margin-top:16px">Closet Cellar · sales@closetcellar.com</p></div></body></html>`;
}

export { esc };
