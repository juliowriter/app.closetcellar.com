import { requireAdmin } from "@/server/auth/require";
import { AdminTabs } from "@/components/admin/admin-tabs";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <div><AdminTabs />{children}</div>;
}
