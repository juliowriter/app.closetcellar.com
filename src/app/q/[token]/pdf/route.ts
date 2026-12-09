import puppeteer from "puppeteer-core";
import { getProjectByToken } from "@/server/projects";
import { latestQuote } from "@/server/quotes";
import { hit } from "@/server/rate-limit";
import { quoteNumber } from "@/lib/format";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const row = await getProjectByToken(token);
  if (!row) return new Response("Not found", { status: 404 });
  const quote = await latestQuote(row.project.id);
  if (!quote?.sentAt) return new Response("Not found", { status: 404 });
  const ip = req.headers.get("x-real-ip") ?? "0";
  if (!(await hit(`pdf:ip:${ip}`, 20, 3600))) return new Response("Too many requests", { status: 429 });

  const port = process.env.PORT || "3080";
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/chromium-browser",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--font-render-hinting=none"],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1100, height: 1400, deviceScaleFactor: 1 });
    await page.goto(`http://127.0.0.1:${port}/q/${token}?print=1`, { waitUntil: "networkidle0", timeout: 45_000 });
    await page.emulateMediaType("print");
    const pdf = await page.pdf({ format: "Letter", printBackground: true, margin: { top: "0.5in", bottom: "0.5in", left: "0.5in", right: "0.5in" } });
    const name = `${quoteNumber(row.project.id, quote.version, row.project.createdAt)}.pdf`;
    return new Response(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
  } finally {
    await browser.close();
  }
}
