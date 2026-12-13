import { getTranslations } from "next-intl/server";
import { requireSession } from "@/server/auth/require";
import { getProject } from "@/server/projects";
import { updateClientAction } from "@/server/actions/projects";
import { setProjectAffiliateAction } from "@/server/actions/affiliates";
import { listAffiliates } from "@/server/affiliates";
import { ClientForm } from "@/components/project/client-form";
import { ProjectAffiliateForm } from "@/components/admin/affiliate-form";

export default async function ClientStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project, client } = await getProject(id, s);
  const affs = s.isAdmin ? await listAffiliates() : [];
  const t = await getTranslations("admin.affiliates");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <ClientForm action={updateClientAction.bind(null, id)} initial={{ ...client, location: project.location, notes: project.notes, consent: project.libraryConsent }} />
      {s.isAdmin && (
        <ProjectAffiliateForm action={setProjectAffiliateAction.bind(null, id)} current={project.affiliateId}
          options={affs.filter((a) => a.active || a.id === project.affiliateId).map((a) => ({ id: a.id, label: `${a.name} (${a.code})${a.active ? "" : ` · ${t("inactive")}`}` }))} />
      )}
    </div>
  );
}
