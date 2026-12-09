import { describe, expect, it } from "vitest";
import { removeItemFromSelections, selectionIds } from "@/domain/selections";

const sel = { woodSidesId: 1, woodBackId: 1, woodCeilingId: 2, rackId: 10, displayId: 30, doorId: 20, lightingId: 40, coolingId: null, addons: [{ id: 60, qty: 1 }, { id: 61, qty: 2 }] };

describe("selections", () => {
  it("lists every referenced item id", () => {
    expect(selectionIds(sel).sort((a, b) => a - b)).toEqual([1, 1, 2, 10, 20, 30, 40, 60, 61]);
    expect(selectionIds(null)).toEqual([]);
  });
  it("removes an item from every slot and from add-ons", () => {
    const a = removeItemFromSelections(sel, 1);
    expect([a.woodSidesId, a.woodBackId, a.woodCeilingId]).toEqual([null, null, 2]);
    const b = removeItemFromSelections(sel, 61);
    expect(b.addons).toEqual([{ id: 60, qty: 1 }]);
    expect(selectionIds(b)).not.toContain(61);
  });
});
