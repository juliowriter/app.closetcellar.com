"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";

/**
 * Catches page and server-action errors. The common one: a page opened before a deploy
 * calls a server action the new build no longer has. A full reload fixes it.
 */
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  const t = useTranslations("appError");
  const stale = /Server Action|failed-to-find-server-action|older or newer deployment|ChunkLoadError|Loading chunk/i.test(error.message);
  useEffect(() => { console.error(error); }, [error]);
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="h2">{stale ? t("staleTitle") : t("title")}</h1>
      <p className="text-sm text-muted">{stale ? t("staleBody") : t("body")}</p>
      <button type="button" onClick={() => window.location.reload()} className="btn-primary"><RefreshCw className="size-4" />{t("reload")}</button>
      {error.digest && <p className="text-[11px] text-muted">ref {error.digest}</p>}
    </main>
  );
}
