import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/require";
import { getPackage, listCatalog } from "@/server/catalog";
import { savePackageAction } from "@/server/actions/admin";
import { PackageForm } from "@/components/admin/package-form";

export default async function PackageEdit({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const id = Number((await params).id);
  const [pkg, items] = await Promise.all([getPackage(id), listCatalog()]);
  if (!pkg) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-4">{pkg.name}</h1>
      <PackageForm key={pkg.updatedAt.getTime()} action={savePackageAction.bind(null, id)} pkg={{ ...pkg, minPrice: Number(pkg.minPrice) }}
        items={items.filter((i) => i.active).map((i) => ({ id: i.id, name: i.name, type: i.type, code: i.attrs.code }))} />
    </div>
  );
}
