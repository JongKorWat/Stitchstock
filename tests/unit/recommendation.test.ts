import { describe, expect, it } from "vitest";
import { recommendAction } from "@/lib/recommendation";
import type { AlertType, Finding } from "@/lib/types";

function finding(type: AlertType, overrides: Partial<Finding["metrics"]> = {}): Finding {
  return {
    findingId: "f_00000001",
    type,
    sku: "T1",
    name: "Test",
    status: "matched",
    severity: 50,
    metrics: {
      unitsSoldLast: 10,
      unitsSoldThis: 20,
      onHandThis: 5,
      deltaUnits: 10,
      changePct: 100,
      coverageDays: 1.75,
      ...overrides,
    },
    rule: { heading: "", expression: "", threshold: "" },
    rowNumbers: { last: 2, current: 2 },
  };
}

describe("recommendAction", () => {
  it("escalates to urgent under one day of cover", () => {
    expect(recommendAction(finding("stockout_risk", { coverageDays: 0.4 })).code).toBe(
      "reorder_urgent",
    );
  });

  it("uses the standard reorder between one and three days", () => {
    expect(recommendAction(finding("stockout_risk", { coverageDays: 1.5 })).code).toBe(
      "reorder_standard",
    );
  });

  it("asks the supplier to expedite a spike with thin cover", () => {
    expect(
      recommendAction(finding("unusual_swing", { coverageDays: 2, changePct: 80 })).code,
    ).toBe("expedite_supplier");
  });

  it("investigates a spike when stock is comfortable", () => {
    expect(
      recommendAction(finding("unusual_swing", { coverageDays: 20, changePct: 80 })).code,
    ).toBe("investigate_demand_spike");
  });

  it("promotes overstock when sales drop and cover is long", () => {
    expect(
      recommendAction(
        finding("unusual_swing", {
          coverageDays: 93,
          changePct: -62.5,
          deltaUnits: -50,
          unitsSoldLast: 80,
          unitsSoldThis: 30,
        }),
      ).code,
    ).toBe("promote_overstock");
  });

  it("verifies the count when sales drop with short cover", () => {
    expect(
      recommendAction(
        finding("unusual_swing", {
          coverageDays: 4,
          changePct: -60,
          deltaUnits: -30,
          unitsSoldLast: 50,
          unitsSoldThis: 20,
        }),
      ).code,
    ).toBe("verify_stock_count");
  });
});
