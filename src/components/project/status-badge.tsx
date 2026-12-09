import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

const COLORS: Record<string, string> = {
  draft: "bg-stone-100 text-stone-700",
  sent: "bg-sky-50 text-sky-800",
  accepted: "bg-emerald-50 text-emerald-800",
  deposit_paid: "bg-emerald-100 text-emerald-900",
  scheduled: "bg-amber-50 text-amber-800",
  installed: "bg-wine-50 text-wine-700",
  lost: "bg-stone-100 text-stone-500 line-through",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const t = useTranslations("status");
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", COLORS[status], className)}>{t(status)}</span>;
}
