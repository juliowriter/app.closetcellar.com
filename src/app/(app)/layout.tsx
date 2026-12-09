import Image from "next/image";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireSession } from "@/server/auth/require";
import { unreadCount } from "@/server/notify";
import { BottomNav, TopLinks } from "@/components/app/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const unread = await unreadCount(s.user.id);
  return (
    <div className="min-h-dvh pb-24 md:pb-10">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-cream/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/projects" className="shrink-0"><Image src="/logo.png" alt="Closet Cellar" width={104} height={50} priority /></Link>
          <div className="flex items-center gap-2">
            <TopLinks isAdmin={s.isAdmin} />
            <Link href="/notifications" className="relative grid size-10 place-items-center rounded-full hover:bg-wine-50" aria-label="Notifications">
              <Bell className="size-5 text-wine-700" />
              {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-wine-600 px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-5">{children}</div>
      <BottomNav isAdmin={s.isAdmin} />
    </div>
  );
}
