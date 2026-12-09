/** Helpers for the catalog item ids inside a project's (or package's default) selections. */
import type { Selections } from "./types";

const ID_SLOTS = ["woodSidesId", "woodBackId", "woodCeilingId", "rackId", "displayId", "doorId", "lightingId", "coolingId"] as const;

/** Every catalog item id the selections reference (slots and add-ons). */
export function selectionIds(sel: Selections | null | undefined): number[] {
  if (!sel) return [];
  const ids = ID_SLOTS.map((k) => sel[k]).filter((v): v is number => typeof v === "number");
  for (const a of sel.addons ?? []) ids.push(a.id);
  return ids;
}

/** The selections without the given item: its slots become null, its add-on is dropped. */
export function removeItemFromSelections(sel: Selections, id: number): Selections {
  const out: Selections = { ...sel };
  for (const k of ID_SLOTS) if (out[k] === id) out[k] = null;
  if (out.addons) out.addons = out.addons.filter((a) => a.id !== id);
  return out;
}
