import type { Locale } from "@/i18n/locales";
import { LOCALE_NAMES } from "@/i18n/locales";
import { cn } from "@/lib/utils";

// SVG flags (emoji flags show as letters on Windows). en = USA, pt = Brazil, es = Spain.
export function Flag({ locale, className }: { locale: Locale; className?: string }) {
  const common = { viewBox: "0 0 30 20", role: "img", "aria-label": LOCALE_NAMES[locale], className: cn("h-4 w-6 rounded-[3px] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]", className) } as const;
  if (locale === "pt") {
    return (
      <svg {...common}>
        <rect width="30" height="20" fill="#009c3b" />
        <path d="M15 2.5 27 10 15 17.5 3 10z" fill="#ffdf00" />
        <circle cx="15" cy="10" r="4.6" fill="#002776" />
        <path d="M10.6 9.1c3-.6 6.2-.2 8.9 1.4" stroke="#fff" strokeWidth=".9" fill="none" />
      </svg>
    );
  }
  if (locale === "es") {
    return (
      <svg {...common}>
        <rect width="30" height="20" fill="#aa151b" />
        <rect y="5" width="30" height="10" fill="#f1bf00" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect width="30" height="20" fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} y={(i * 20) / 13} width="30" height={20 / 13} fill="#b22234" />)}
      <rect width="13" height={(20 / 13) * 7} fill="#3c3b6e" />
      {[[2.2, 2], [6.5, 2], [10.8, 2], [4.3, 4.5], [8.6, 4.5], [2.2, 7], [6.5, 7], [10.8, 7], [4.3, 9.5], [8.6, 9.5]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r=".55" fill="#fff" />
      ))}
    </svg>
  );
}
