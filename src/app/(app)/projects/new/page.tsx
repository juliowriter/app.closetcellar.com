import { getTranslations } from "next-intl/server";
import { ClientForm } from "@/components/project/client-form";
import { createProjectAction } from "@/server/actions/projects";

export const metadata = { title: "New project" };

export default async function NewProjectPage() {
  const t = await getTranslations("projects");
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="h1 mb-1">{t("newTitle")}</h1>
      <p className="mb-5 text-sm text-muted">{t("newHelp")}</p>
      <ClientForm action={createProjectAction} isNew />
    </div>
  );
}
