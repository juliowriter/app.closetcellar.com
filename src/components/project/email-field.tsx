"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { checkClientEmailAction } from "@/server/actions/projects";

/** Client email input that runs the hard email check on blur and shows a warning (never blocks saving). */
export function EmailField({ label, defaultValue }: { label: string; defaultValue: string }) {
  const t = useTranslations("client.emailWarn");
  const ref = useRef<HTMLInputElement>(null);
  const [warn, setWarn] = useState<{ reason: string; suggestion?: string } | null>(null);
  const seq = useRef(0);
  async function check() {
    const v = ref.current?.value.trim() ?? "";
    const n = ++seq.current;
    if (!v) { setWarn(null); return; }
    try {
      const r = await checkClientEmailAction(v);
      if (n === seq.current) setWarn(r.ok ? null : { reason: r.reason ?? "syntax", suggestion: r.suggestion });
    } catch { /* ignore */ }
  }
  return (
    <div>
      <label className="label" htmlFor="email">{label}</label>
      <input ref={ref} id="email" name="email" type="email" defaultValue={defaultValue} onBlur={check} onChange={() => setWarn(null)} className="input" />
      {warn && (
        <p className="mt-1 text-xs text-amber-800">
          {t(warn.reason)}{" "}
          {warn.suggestion && (
            <button type="button" className="underline" onClick={() => { if (ref.current) ref.current.value = warn.suggestion!; setWarn(null); }}>
              {t("didYouMean", { email: warn.suggestion })}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
