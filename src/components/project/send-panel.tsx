"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, Mail, FileDown, ExternalLink, Loader2, Lock, Check, MessageCircle } from "lucide-react";
import { finalizeQuoteAction, emailQuoteAction, logShareAction, setStatusAction } from "@/server/actions/projects";
import { cn } from "@/lib/utils";

const STATUSES = ["draft", "sent", "accepted", "deposit_paid", "scheduled", "installed", "lost"] as const;

interface Props {
  projectId: number;
  url: string;
  waUrl: string | null;
  hasEmail: boolean;
  status: string;
  locked: { version: number; total: string } | null;
  liveTotal: string;
  upToDate: boolean;
}

export function SendPanel({ projectId, url, waUrl, hasEmail, status, locked, liveTotal, upToDate }: Props) {
  const t = useTranslations("send");
  const ts = useTranslations("status");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const finalize = () => start(async () => { await finalizeQuoteAction(projectId); router.refresh(); });
  const copy = async () => {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true); setTimeout(() => setCopied(false), 2000);
    void logShareAction(projectId, "link");
  };
  const email = () => start(async () => {
    const r = await emailQuoteAction(projectId);
    setMsg(r.ok ? { ok: true, text: t("emailSent") } : { ok: false, text: t(`errors.${r.error}`) });
    router.refresh();
  });

  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-5">
        {locked ? (
          <div className="flex items-start gap-3">
            <Lock className="mt-0.5 size-5 text-gold-500" />
            <div className="flex-1">
              <p className="font-semibold">{t("lockedTitle", { v: locked.version, total: locked.total })}</p>
              <p className="text-sm text-muted">{upToDate ? t("lockedHelp") : t("changedHelp", { total: liveTotal })}</p>
            </div>
          </div>
        ) : <p className="text-sm text-muted">{t("notLocked", { total: liveTotal })}</p>}
        {(!locked || !upToDate) && (
          <button type="button" onClick={finalize} disabled={pending} className="btn-primary w-full py-3">
            {pending ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
            {locked ? t("lockNew", { v: locked.version + 1 }) : t("lock")}
          </button>
        )}
      </div>

      {locked && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {waUrl ? (
            <a href={waUrl} target="_blank" rel="noreferrer" onClick={() => void logShareAction(projectId, "whatsapp")} className="btn bg-[#25D366] py-4 text-white hover:brightness-95">
              <MessageCircle className="size-5" />WhatsApp
            </a>
          ) : <span className="btn-ghost py-4 text-muted">{t("noPhone")}</span>}
          <button type="button" onClick={email} disabled={pending || !hasEmail} className="btn-ghost py-4"><Mail className="size-5" />{hasEmail ? t("email") : t("noEmail")}</button>
          <button type="button" onClick={copy} className="btn-ghost py-4">{copied ? <Check className="size-5 text-emerald-600" /> : <Copy className="size-5" />}{copied ? t("copied") : t("copy")}</button>
          <a href={`${url}/pdf`} onClick={() => void logShareAction(projectId, "pdf")} className="btn-ghost py-4"><FileDown className="size-5" />PDF</a>
          <a href={url} target="_blank" rel="noreferrer" className="btn-ghost py-4"><ExternalLink className="size-5" />{t("open")}</a>
        </div>
      )}
      {msg && <p className={cn("text-sm", msg.ok ? "text-emerald-700" : "text-red-700")}>{msg.text}</p>}

      <div className="card p-4">
        <p className="label">{t("status")}</p>
        <div className="flex flex-wrap gap-1.5">
          {STATUSES.map((st) => (
            <button key={st} type="button" disabled={pending} onClick={() => start(async () => { await setStatusAction(projectId, st); router.refresh(); })}
              className={cn("chip px-3 py-1.5", status === st && "chip-on")}>{ts(st)}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
