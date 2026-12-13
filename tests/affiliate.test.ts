import { describe, expect, it } from "vitest";
import { commissionFor, displayName, normCode, referralStage, isEarningStatus } from "@/domain/affiliate";

describe("affiliate", () => {
  it("normalizes codes", () => {
    expect(normCode(" AER ")).toBe("aer");
    expect(normCode("ab")).toBeNull();
    expect(normCode("ab!")).toBeNull();
    expect(normCode(undefined)).toBeNull();
  });
  it("percent commission rounds to cents", () => {
    expect(commissionFor({ commissionMode: "percent", commissionPct: 7.5 }, { total: 8999, packageId: 1 })).toBe(674.93);
    expect(commissionFor({ commissionMode: "percent", commissionPct: 0 }, { total: 8999, packageId: 1 })).toBe(0);
  });
  it("fixed commission per package", () => {
    const t = { commissionMode: "fixed" as const, commissionPct: 10, commissionFixed: { "1": 200, "3": 600 } };
    expect(commissionFor(t, { total: 9000, packageId: 3 })).toBe(600);
    expect(commissionFor(t, { total: 9000, packageId: 2 })).toBe(0);
    expect(commissionFor(t, { total: 9000, packageId: null })).toBe(0);
  });
  it("stages", () => {
    expect(referralStage({ status: "sent" })).toBe("estimate");
    expect(referralStage({ status: "sent", visitRequestedAt: new Date() })).toBe("visit");
    expect(referralStage({ status: "deposit_paid" })).toBe("deposit_paid");
    expect(isEarningStatus("installed")).toBe(true);
    expect(isEarningStatus("accepted")).toBe(false);
  });
  it("display names", () => {
    expect(displayName("Maria da Silva")).toBe("Maria S.");
    expect(displayName("  Ana ")).toBe("Ana");
  });
});
