import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "../db";
import { passwordTokens, users } from "../db/schema";
import { newId, sha256 } from "../ids";
import { emailLayout, esc, sendEmail } from "../email";

/** One-time link for invites (7 days) and password resets (1 hour). */
export async function createPasswordLink(userId: number, purpose: "reset" | "invite") {
  const token = newId(24);
  const ttl = purpose === "invite" ? 7 * 86400_000 : 3600_000;
  await db.insert(passwordTokens).values({ userId, tokenHash: sha256(token), purpose, expiresAt: new Date(Date.now() + ttl) });
  return `${process.env.APP_URL}/reset/${token}`;
}

export async function findPasswordToken(token: string) {
  const [row] = await db.select({ t: passwordTokens, u: users }).from(passwordTokens)
    .innerJoin(users, eq(users.id, passwordTokens.userId))
    .where(and(eq(passwordTokens.tokenHash, sha256(token)), isNull(passwordTokens.usedAt), gt(passwordTokens.expiresAt, new Date()), eq(users.active, true)));
  return row ?? null;
}

const COPY = {
  invite: {
    en: { s: "You're invited to Closet Cellar", b: (n: string) => `Hi ${n},<br><br>You've been added to the Closet Cellar app. Set your password to get started. This link works for 7 days.`, c: "Set my password" },
    pt: { s: "Seu convite para o Closet Cellar", b: (n: string) => `Olá ${n},<br><br>Você foi adicionado ao app Closet Cellar. Crie sua senha para começar. O link vale por 7 dias.`, c: "Criar minha senha" },
    es: { s: "Tu invitación a Closet Cellar", b: (n: string) => `Hola ${n},<br><br>Te agregaron a la app de Closet Cellar. Crea tu contraseña para empezar. El enlace vale por 7 días.`, c: "Crear mi contraseña" },
  },
  reset: {
    en: { s: "Reset your Closet Cellar password", b: (n: string) => `Hi ${n},<br><br>Use the button below to choose a new password. The link works for 1 hour. If you didn't ask for this, ignore this email.`, c: "Choose a new password" },
    pt: { s: "Redefina sua senha do Closet Cellar", b: (n: string) => `Olá ${n},<br><br>Use o botão abaixo para escolher uma nova senha. O link vale por 1 hora. Se não foi você, ignore este e-mail.`, c: "Escolher nova senha" },
    es: { s: "Restablece tu contraseña de Closet Cellar", b: (n: string) => `Hola ${n},<br><br>Usa el botón para elegir una nueva contraseña. El enlace vale por 1 hora. Si no lo pediste, ignora este correo.`, c: "Elegir nueva contraseña" },
  },
} as const;

export async function sendPasswordEmail(user: { id: number; name: string; email: string; locale: "en" | "pt" | "es" }, purpose: "reset" | "invite") {
  const url = await createPasswordLink(user.id, purpose);
  const c = COPY[purpose][user.locale] ?? COPY[purpose].en;
  return sendEmail(user.email, c.s, emailLayout(`<p>${c.b(esc(user.name))}</p>`, { href: url, label: c.c }));
}
