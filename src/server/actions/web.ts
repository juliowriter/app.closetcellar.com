"use server";

/**
 * Public self-service estimate (/start) and the client's "request a visit" button.
 * Everything here is callable by anyone: no session, rate-limited, validated, and nothing is written
 * until the client passes the contact checks. Renderings are queued only after that, at most one pair
 * per email address per 30 days (setting), within the monthly rendering budget.
 */
import { and, eq } from "drizzle-orm";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { db } from "../db";
import { clients, photos, projects, users } from "../db/schema";
import { getSettings } from "../settings";
import { hit } from "../rate-limit";
import { requestMeta } from "../request";
import { checkEmail } from "../email-check";
import { getPackage, listCatalog, toPriceItem } from "../catalog";
import { getProjectByToken, normProject } from "../projects";
import { lockQuote } from "../quotes";
import { requestRenders } from "../renders";
import { putImage } from "../storage";
import { activeAffiliateByCode, notifyNewReferral } from "../affiliates";
import { newSlug } from "../ids";
import { activeAdminIds, emailSeller, esc, notify } from "../notify";
import { emailLayout, sendEmail } from "../email";
import { webMeasurements, webSelections, webStateSchema } from "@/domain/web-estimate";
import { ESTIMATE_EMAIL_COPY, ESTIMATE_TERMS_VERSION } from "@/i18n/quote-copy";
import { money } from "@/lib/format";
import type { Lang } from "@/domain/types";

export type EstimateResult = { ok: true; url: string } | { ok: false; error: string; suggestion?: string };

const MAX_PHOTO = 25 * 1024 * 1024;

async function leadOwner(sellerCode: string | null, configured: number | null): Promise<number | null> {
  if (sellerCode && /^[\w-]{3,16}$/.test(sellerCode)) {
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.webCode, sellerCode), eq(users.active, true)));
    if (u) return u.id;
  }
  if (configured) {
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, configured), eq(users.active, true)));
    if (u) return u.id;
  }
  return (await activeAdminIds())[0] ?? null;
}

export async function submitEstimateAction(fd: FormData): Promise<EstimateResult> {
  const { web, pricing } = await getSettings();
  if (!web.enabled) return { ok: false, error: "closed" };
  if (String(fd.get("website") ?? "")) return { ok: false, error: "generic" }; // honeypot

  let state;
  try { state = webStateSchema.parse(JSON.parse(String(fd.get("state") ?? "{}"))); } catch { return { ok: false, error: "generic" }; }
  const name = String(fd.get("name") ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (name.length < 2) return { ok: false, error: "name" };
  if (fd.get("ack") !== "on") return { ok: false, error: "ack" };
  const phone = parsePhoneNumberFromString(String(fd.get("phone") ?? ""), "US");
  if (!phone?.isValid()) return { ok: false, error: "phone" };

  const { ip, ua } = await requestMeta();
  // Attempts (each runs the email check) vs. estimates actually created.
  if (!(await hit(`web:try:${ip}`, 20, 3600))) return { ok: false, error: "rate" };

  const email = await checkEmail(String(fd.get("email") ?? ""));
  if (!email.ok) return { ok: false, error: `email_${email.reason}`, suggestion: email.suggestion };
  if (!(await hit(`web:em:${email.email}`, 3, 86_400))) return { ok: false, error: "rate" };

  const measurements = webMeasurements(state, pricing);
  if (!measurements) return { ok: false, error: "size" };
  const pkg = await getPackage(state.packageId);
  if (!pkg || !pkg.active) return { ok: false, error: "package" };
  const active = (await listCatalog({ activeOnly: true })).map(toPriceItem);
  const selections = webSelections(state, pkg.defaults.selections ?? {}, active, pkg.climate);

  if (!(await hit(`web:ip:${ip}`, web.maxEstimatesPerIpPerDay, 86_400))) return { ok: false, error: "rate" };
  const owner = await leadOwner(String(fd.get("s") ?? "") || null, web.leadOwnerUserId);
  if (!owner) return { ok: false, error: "closed" };
  const affiliate = await activeAffiliateByCode(fd.get("a"));

  // Validate photos before writing anything.
  const files: { shot: "door" | "door_open"; file: File }[] = [];
  for (const shot of ["door", "door_open"] as const) {
    const f = fd.get(shot);
    if (f instanceof File && f.size > 0) {
      if (f.size > MAX_PHOTO) return { ok: false, error: "generic" };
      files.push({ shot, file: f });
    }
  }

  const lang = state.lang as Lang;
  const [c] = await db.insert(clients).values({ name, email: email.email, phone: phone.number, language: lang }).$returningId();
  const token = newSlug(20);
  const [pr] = await db.insert(projects).values({
    clientId: c.id, sellerId: owner, location: state.location, packageId: pkg.id, publicToken: token, source: "web", affiliateId: affiliate?.id ?? null,
    measurements, selections, estimateAck: { at: new Date().toISOString(), ip, userAgent: ua.slice(0, 300), termsVersion: ESTIMATE_TERMS_VERSION, lang },
  }).$returningId();

  for (const { shot, file } of files) {
    try {
      const img = await putImage(`photos/${pr.id}`, Buffer.from(await file.arrayBuffer()));
      await db.insert(photos).values({ projectId: pr.id, shotType: shot, fileKey: img.fileKey, thumbKey: img.thumbKey, width: img.width, height: img.height });
    } catch (e) {
      console.error("[web] photo failed", e); // the estimate still works; renders fall back to the other photo or a template
    }
  }

  const [row] = await db.select().from(projects).where(eq(projects.id, pr.id));
  const project = normProject(row);
  const quote = await lockQuote(project);
  const total = money(Number(quote.total), lang);

  // One rendering pair per email per 30 days; never blocks the estimate.
  if (await hit(`web:render:${email.email}`, Math.max(0, web.maxRenderPairsPerEmail30d), 30 * 86_400)) {
    const r = await requestRenders(pr.id, null, { aspect: "square", labeled: true });
    if (!r.ok) console.warn("[web] renders not queued:", r.error);
  }

  const link = `${process.env.APP_URL}/projects/${pr.id}/send`;
  const ownerTotal = { en: money(Number(quote.total), "en"), pt: money(Number(quote.total), "pt"), es: money(Number(quote.total), "es") };
  await notify(owner, pr.id, "web_lead", { client: name, total: Number(quote.total) });
  const who = `<b>${esc(name)}</b> · ${esc(email.email)} · ${esc(phone.formatInternational())}${affiliate ? ` · ${esc(affiliate.name)} (${affiliate.code})` : ""}`;
  await emailSeller(owner,
    { en: `New web estimate: ${name}`, pt: `Nova estimativa pelo site: ${name}`, es: `Nuevo estimado web: ${name}` },
    {
      en: `${who}<br>Estimate: <b>${ownerTotal.en}</b>${measurements.estimated ? " (standard size)" : ""}.`,
      pt: `${who}<br>Estimativa: <b>${ownerTotal.pt}</b>${measurements.estimated ? " (tamanho padrão)" : ""}.`,
      es: `${who}<br>Estimado: <b>${ownerTotal.es}</b>${measurements.estimated ? " (tamaño estándar)" : ""}.`,
    }, link, pr.id);
  if (affiliate) await notifyNewReferral(affiliate.id, pr.id, name).catch((e) => console.error("[affiliate] notify failed", e));
  const ec = ESTIMATE_EMAIL_COPY[lang];
  await sendEmail(email.email, ec.subject, emailLayout(`<p>${ec.body(esc(name.split(" ")[0]), total)}</p>`, { href: `${process.env.APP_URL}/q/${token}`, label: ec.cta }), pr.id)
    .catch((e) => console.error("[web] client email failed", e));

  return { ok: true, url: `/q/${token}` };
}

/** "Request a measurement visit" on a self-service estimate. */
export async function requestVisitAction(token: string): Promise<{ ok: boolean }> {
  const { ip } = await requestMeta();
  if (!(await hit(`web:visit:${ip}`, 10, 3600))) return { ok: false };
  const found = await getProjectByToken(token);
  if (!found || found.project.source !== "web") return { ok: false };
  const { project, client } = found;
  if (!project.visitRequestedAt) {
    await db.update(projects).set({ visitRequestedAt: new Date() }).where(eq(projects.id, project.id));
    await notify(project.sellerId, project.id, "visit_request", { client: client.name });
    const phone = client.phone ? ` · ${esc(client.phone)}` : "";
    await emailSeller(project.sellerId,
      { en: `Visit requested: ${client.name}`, pt: `Visita pedida: ${client.name}`, es: `Visita solicitada: ${client.name}` },
      {
        en: `<b>${esc(client.name)}</b>${phone} asked for a measurement visit.`,
        pt: `<b>${esc(client.name)}</b>${phone} pediu uma visita para medição.`,
        es: `<b>${esc(client.name)}</b>${phone} pidió una visita de medición.`,
      }, `${process.env.APP_URL}/projects/${project.id}/send`, project.id);
  }
  return { ok: true };
}

