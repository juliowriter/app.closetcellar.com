import { and, eq, gte } from "drizzle-orm";
import { registerHandler } from "./queue";
import { runRenderJob } from "@/server/renders";
import { db } from "@/server/db";
import { clients, projects, quoteEvents } from "@/server/db/schema";
import { emailSeller, esc } from "@/server/notify";

registerHandler("render", async (p) => {
  await runRenderJob(Number(p.renderingId), Number(p._attempt ?? 1), Number(p._maxAttempts ?? 3));
});

const KIND = {
  en: { wood: "wood", rack: "rack finish", display: "thermometer + hygrometer", door: "door" },
  pt: { wood: "madeira", rack: "acabamento do rack", display: "termômetro + higrômetro", door: "porta" },
  es: { wood: "madera", rack: "acabado del rack", display: "termómetro + higrómetro", door: "puerta" },
} as const;

/** One email summarizing a client's finish changes in a 15-minute window. */
registerHandler("client_change_digest", async (p) => {
  const projectId = Number(p.projectId);
  const [row] = await db.select({ p: projects, c: clients }).from(projects).innerJoin(clients, eq(clients.id, projects.clientId)).where(eq(projects.id, projectId));
  if (!row) return;
  const events = await db.select().from(quoteEvents)
    .where(and(eq(quoteEvents.projectId, projectId), eq(quoteEvents.type, "client_change"), gte(quoteEvents.createdAt, new Date(Number(p.since)))));
  if (!events.length) return;
  const data = events.map((e) => (typeof e.data === "string" ? JSON.parse(e.data) : e.data) as { kind: keyof typeof KIND.en; name: string; to: number });
  const last = data[data.length - 1];
  const name = esc(row.c.name);
  const total = `$${Number(last.to).toLocaleString("en-US")}`;
  const list = (l: keyof typeof KIND) => `<ul>${data.map((d) => `<li>${KIND[l][d.kind] ?? d.kind}: <b>${esc(String(d.name ?? ""))}</b></li>`).join("")}</ul>`;
  await emailSeller(row.p.sellerId,
    { en: `${row.c.name} changed finishes on their quote`, pt: `${row.c.name} mudou acabamentos no orçamento`, es: `${row.c.name} cambió acabados en su cotización` },
    {
      en: `${name} made ${data.length} change(s):${list("en")}New total: <b>${total}</b>`,
      pt: `${name} fez ${data.length} mudança(s):${list("pt")}Novo total: <b>${total}</b>`,
      es: `${name} hizo ${data.length} cambio(s):${list("es")}Nuevo total: <b>${total}</b>`,
    },
    `${process.env.APP_URL}/projects/${projectId}/send`, projectId);
});
