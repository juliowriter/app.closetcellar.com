"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { catalogUsageAction, deleteCatalogItemAction, type CatalogUsage } from "@/server/actions/admin";

/** Delete button + confirmation that says where the item is used. */
export function DeleteCatalogItem({ id, name }: { id: number; name: string }) {
  const t = useTranslations("admin.catalog");
  const ref = useRef<HTMLDialogElement>(null);
  const [usage, setUsage] = useState<CatalogUsage | null>(null);
  const [loading, startLoad] = useTransition();
  const [deleting, startDelete] = useTransition();

  const open = () => startLoad(async () => {
    setUsage(await catalogUsageAction(id));
    ref.current?.showModal();
  });
  const used = usage && (usage.packages.length > 0 || usage.draftProjects > 0 || usage.sentProjects > 0);

  return (
    <>
      <button type="button" onClick={open} disabled={loading} className="btn-ghost py-1.5 text-xs text-red-700">
        <Trash2 className="size-3.5" />{t("delete")}
      </button>
      <dialog ref={ref} className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 shadow-xl backdrop:bg-black/40">
        <div className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">{t("deleteTitle", { name })}</h2>
          {usage && !used && <p className="text-sm text-muted">{t("deleteUnused")}</p>}
          {usage && usage.packages.length > 0 && <p className="text-sm">{t("deleteDefaults", { packages: usage.packages.join(", ") })}</p>}
          {usage && (usage.draftProjects > 0 || usage.sentProjects > 0) && (
            <p className="text-sm">{t("deleteProjects", { count: usage.draftProjects + usage.sentProjects })}</p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => ref.current?.close()} className="btn-ghost">{t("cancel")}</button>
            <button type="button" disabled={deleting} onClick={() => startDelete(() => deleteCatalogItemAction(id))}
              className="btn-primary bg-red-700 hover:bg-red-800"><Trash2 className="size-4" />{t("delete")}</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
