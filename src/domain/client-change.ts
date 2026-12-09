/** What a client may change on their quote link, and how it reprices. Pure. */
import { priceQuote } from "./pricing";
import type { PriceItem, PriceSnapshot, Selections } from "./types";

export type ClientChange = { kind: "wood" | "rack" | "display" | "door"; itemId: number };

/** What the client may switch to, from the active catalog. */
export function clientOptions(active: PriceItem[], all: PriceItem[], sel: Selections, snap: PriceSnapshot) {
  const currentRack = all.find((i) => i.id === sel.rackId);
  return {
    wood: active.filter((i) => i.type === "wood"),
    rack: active.filter((i) => i.type === "rack" && (!currentRack || i.attrs.rackType === currentRack.attrs.rackType)),
    display: snap.package?.climate ? [] : active.filter((i) => i.type === "display"),
    door: active.filter((i) => i.type === "door" && (!snap.package?.climate || i.attrs.climateReady)),
  };
}

/** Prices a client-side change with the sent quote's settings and prices; new items at today's catalog price. */
export function repriceForClient(snap: PriceSnapshot, current: PriceItem[], selections: Selections) {
  const snapIds = new Set(snap.items.map((i) => i.id));
  const items = [...snap.items, ...current.filter((i) => !snapIds.has(i.id))];
  const result = priceQuote({ measurements: snap.measurements, selections, items, pkg: snap.package, settings: snap.settings, discountPct: snap.discountPct });
  const used = new Set(result.lines.map((l) => l.itemId).filter(Boolean));
  const snapshot: PriceSnapshot = { ...snap, items: items.filter((i) => used.has(i.id) || snapIds.has(i.id)), selections };
  return { result, snapshot };
}

export function applyChangeToSelections(before: Selections, change: ClientChange): Selections {
  const sel: Selections = { ...before };
  if (change.kind === "wood") {
    // One wood for every clad surface the seller had chosen.
    const any = sel.woodSidesId || sel.woodBackId || sel.woodCeilingId;
    if (sel.woodSidesId || !any) sel.woodSidesId = change.itemId;
    if (sel.woodBackId) sel.woodBackId = change.itemId;
    if (sel.woodCeilingId) sel.woodCeilingId = change.itemId;
  } else if (change.kind === "rack") sel.rackId = change.itemId;
  else if (change.kind === "display") sel.displayId = change.itemId;
  else sel.doorId = change.itemId;
  return sel;
}

