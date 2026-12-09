import { requireSession } from "@/server/auth/require";
import { getProject } from "@/server/projects";
import { updateClientAction } from "@/server/actions/projects";
import { ClientForm } from "@/components/project/client-form";

export default async function ClientStep({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const id = Number((await params).id);
  const { project, client } = await getProject(id, s);
  return (
    <div className="mx-auto max-w-2xl">
      <ClientForm action={updateClientAction.bind(null, id)} initial={{ ...client, location: project.location, notes: project.notes, consent: project.libraryConsent }} />
    </div>
  );
}
