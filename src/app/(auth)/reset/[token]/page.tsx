import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { findPasswordToken } from "@/server/auth/tokens";
import { ResetForm } from "./form";

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const row = await findPasswordToken(token);
  const t = await getTranslations("auth");
  if (!row) {
    return (
      <div className="card space-y-3 p-6">
        <h1 className="h2">{t("errors.link_expired")}</h1>
        <Link href="/forgot" className="btn-primary w-full">{t("sendLink")}</Link>
      </div>
    );
  }
  return <ResetForm token={token} name={row.u.name} invite={row.t.purpose === "invite"} />;
}
