import { EMAIL_COPY } from "@/i18n/quote-copy";
import { money, quoteNumber } from "@/lib/format";
import { emailLayout, esc } from "./email";
import type { ClientRow, ProjectRow, QuoteRow } from "./projects";
import type { User } from "./auth/session";
import type { Lang } from "@/domain/types";

export function quoteUrl(p: ProjectRow) {
  return `${process.env.APP_URL}/q/${p.publicToken}`;
}

export function quoteEmail({ client, project, quote, seller }: { client: ClientRow; project: ProjectRow; quote: QuoteRow; seller: User }) {
  const l = (client.language ?? "en") as Lang;
  const c = EMAIL_COPY[l] ?? EMAIL_COPY.en;
  const n = quoteNumber(project.id, quote.version, project.createdAt);
  const sig = `${esc(seller.name)}<br>Closet Cellar${seller.phone ? `<br>${esc(seller.phone)}` : ""}`;
  return {
    subject: c.subject(n),
    html: emailLayout(`<p>${c.body(esc(client.name.split(" ")[0]), sig, money(Number(quote.total), l))}</p>`, { href: quoteUrl(project), label: c.cta }),
  };
}
