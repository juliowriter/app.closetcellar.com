"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reloads the server page every few seconds while renderings are being made (stops after ~4 minutes). */
export function RendersRefresher({ every = 6000, maxMs = 240_000 }: { every?: number; maxMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => { if (Date.now() - started > maxMs) clearInterval(id); else router.refresh(); }, every);
    return () => clearInterval(id);
  }, [router, every, maxMs]);
  return null;
}
