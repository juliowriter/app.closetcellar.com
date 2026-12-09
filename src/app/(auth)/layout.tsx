import Image from "next/image";
import { LangSwitch } from "@/components/ui/lang-switch";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <Image src="/logo.png" alt="Closet Cellar" width={170} height={81} priority />
        <LangSwitch />
      </div>
      {children}
    </main>
  );
}
