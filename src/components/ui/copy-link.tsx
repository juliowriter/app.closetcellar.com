"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";

/** A public link with Copy / Open / WhatsApp share buttons. */
export function CopyLink({ url, share }: { url: string; share?: string }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2">
      <input readOnly value={url} onFocus={(e) => e.target.select()} className="input font-mono text-sm" />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" onClick={async () => { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}{copied ? t("copied") : t("copy")}
        </button>
        <a href={url} target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink className="size-4" />{t("open")}</a>
        {share !== undefined && <a href={`https://wa.me/?text=${encodeURIComponent(`${share} ${url}`.trim())}`} target="_blank" rel="noreferrer" className="btn-ghost"><MessageCircle className="size-4" />WhatsApp</a>}
      </div>
    </div>
  );
}
