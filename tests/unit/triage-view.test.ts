import { describe, expect, it } from "vitest";
import type { TriagePick } from "@/lib/ai-contract";
import { orderFindings } from "@/lib/triage-view";
import type { AlertType, Finding } from "@/lib/types";

function finding(
  findingId: string,
  sku: string,
  severity: number,
  type: AlertType = "unusual_swing",
): Finding {
  return {
    findingId,
    type,
    sku,
    name: `${sku} name`,
    status: "matched",
    severity,
    metrics: {
      unitsSoldLast: 10,
      unitsSoldThis: 20,
      onHandThis: 5,
      deltaUnits: 10,
      changePct: 100,
      coverageDays: 1.75,
    },
    rule: { heading: "", expression: "", threshold: "" },
    rowNumbers: { last: 2, current: 2 },
  };
}

function pick(findingId: string, rank: number): TriagePick {
  return { findingId, rank, actionCode: "reorder_standard" };
}

describe("orderFindings", () => {
  it("sorts by severity, then normalised SKU, then type, regardless of input order", () => {
    const input = [
      finding("f_c", "c33", 50),
      finding("f_a", "A10", 50, "stockout_risk"),
      finding("f_b", "a10", 50),
      finding("f_top", "Z99", 70),
    ];

    const ordered = orderFindings(input, []);

    expect(ordered.map((item) => `${item.sku}:${item.type}`)).toEqual([
      "Z99:unusual_swing",
      "A10:stockout_risk",
      "a10:unusual_swing",
      "c33:unusual_swing",
    ]);
  });

  it("puts accepted picks first by rank and keeps severity order behind them", () => {
    const input = [finding("f_1", "A1", 90), finding("f_2", "B2", 80), finding("f_3", "C3", 70)];

    const ordered = orderFindings(input, [pick("f_3", 1), pick("f_1", 2)]);

    expect(ordered.map((item) => item.findingId)).toEqual(["f_3", "f_1", "f_2"]);
  });
});
