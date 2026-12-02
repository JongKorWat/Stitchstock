import { describe, expect, it } from "vitest";
import {
  buildComparison,
  makeFindingId,
  salesChangePercent,
  stockCoverageDays,
  STOCKOUT_COVERAGE_THRESHOLD_DAYS,
  SWING_MIN_PERCENT,
  SWING_MIN_UNITS,
} from "@/lib/analysis";
import { parseCsvFile } from "@/lib/csv";
import {
  DEMO_LAST_WEEK_CSV,
  DEMO_LAST_WEEK_FILE,
  DEMO_THIS_WEEK_CSV,
  DEMO_THIS_WEEK_FILE,
} from "@/lib/demo";
import type { Dataset } from "@/lib/types";

function dataset(fileName: string, rows: Array<[string, string, number, number]>): Dataset {
  return {
    fileName,
    rows: rows.map(([sku, name, unitsSold, onHand], index) => ({
      sku,
      name,
      unitsSold,
      onHand,
      rowNumber: index + 2,
    })),
  };
}

function demoResult() {
  const last = parseCsvFile(DEMO_LAST_WEEK_CSV, DEMO_LAST_WEEK_FILE);
  const current = parseCsvFile(DEMO_THIS_WEEK_CSV, DEMO_THIS_WEEK_FILE);
  if (!last.ok || !current.ok) throw new Error("demo CSVs must parse");
  return buildComparison(last.dataset, current.dataset);
}

describe("salesChangePercent", () => {
  it("computes the A17 change", () => {
    expect(salesChangePercent(14, 28)).toBe(100);
  });

  it("returns null when last week sold nothing", () => {
    expect(salesChangePercent(0, 10)).toBeNull();
  });

  it("keeps negative changes negative", () => {
    expect(salesChangePercent(80, 30)).toBeCloseTo(-62.5, 10);
  });
});

describe("stockCoverageDays", () => {
  it("computes A17 coverage at 1.5 days", () => {
    expect(stockCoverageDays(6, 28)).toBeCloseTo(1.5, 10);
  });

  it("returns null when this week sold nothing", () => {
    expect(stockCoverageDays(10, 0)).toBeNull();
  });
});

describe("demo comparison", () => {
  it("produces the A17 judge case with both alerts and both row numbers", () => {
    const result = demoResult();
    const a17 = result.items.find((item) => item.sku === "A17");
    expect(a17).toBeDefined();
    if (!a17) return;

    expect(a17.status).toBe("matched");
    expect(a17.changePct).toBe(100);
    expect(a17.coverageDays).toBe(1.5);
    expect(a17.findings.map((finding) => finding.type).sort()).toEqual([
      "stockout_risk",
      "unusual_swing",
    ]);

    const stockout = a17.findings.find((finding) => finding.type === "stockout_risk");
    expect(stockout?.severity).toBe(85);
    expect(stockout?.rowNumbers).toEqual({ last: 2, current: 2 });
    expect(stockout?.rule.expression).toContain("6 on hand");
    expect(stockout?.rule.expression).toContain("1.5 days");

    const swing = a17.findings.find((finding) => finding.type === "unusual_swing");
    expect(swing?.metrics.unitsSoldLast).toBe(14);
    expect(swing?.metrics.unitsSoldThis).toBe(28);
    expect(swing?.metrics.deltaUnits).toBe(14);
  });

  it("counts matched, new, missing, stockouts and swings", () => {
    const result = demoResult();
    expect(result.summary).toEqual({
      totalSkus: 10,
      matched: 8,
      newSkus: 1,
      missingSkus: 1,
      stockoutRisks: 4,
      unusualSwings: 4,
    });
  });

  it("classifies a new SKU without zero-filling last week", () => {
    const result = demoResult();
    const newSku = result.items.find((item) => item.sku === "N77");
    expect(newSku?.status).toBe("new");
    expect(newSku?.last).toBeNull();
    expect(newSku?.changePct).toBeNull();
    expect(newSku?.coverageDays).toBeCloseTo(2.8, 10);
    expect(newSku?.findings.map((finding) => finding.type)).toEqual(["stockout_risk"]);
    expect(newSku?.findings[0]?.metrics.unitsSoldLast).toBeNull();
  });

  it("classifies a missing SKU and raises no alerts for it", () => {
    const result = demoResult();
    const missing = result.items.find((item) => item.sku === "M01");
    expect(missing?.status).toBe("missing");
    expect(missing?.current).toBeNull();
    expect(missing?.changePct).toBeNull();
    expect(missing?.coverageDays).toBeNull();
    expect(missing?.findings).toEqual([]);
  });

  it("keeps a 0 -> 2 SKU at N/A change and computes its coverage", () => {
    const result = demoResult();
    const zeroBase = result.items.find((item) => item.sku === "D22");
    expect(zeroBase?.changePct).toBeNull();
    expect(zeroBase?.coverageDays).toBeCloseTo(105, 10);
    expect(zeroBase?.findings).toEqual([]);
  });

  it("does not raise alerts for a zero-sold SKU", () => {
    const result = demoResult();
    const zeroSold = result.items.find((item) => item.sku === "Z90");
    expect(zeroSold?.coverageDays).toBeNull();
    expect(zeroSold?.findings).toEqual([]);
  });
});

describe("alert thresholds", () => {
  it("includes exactly 5 units and exactly 30 percent", () => {
    const result = buildComparison(
      dataset("last.csv", [["T1", "Threshold", 10, 50]]),
      dataset("this.csv", [["T1", "Threshold", 15, 50]]),
    );
    expect(result.findings.filter((finding) => finding.type === "unusual_swing")).toHaveLength(1);
  });

  it("rejects a swing below the unit threshold", () => {
    const result = buildComparison(
      dataset("last.csv", [["T1", "Threshold", 4, 50]]),
      dataset("this.csv", [["T1", "Threshold", 8, 50]]),
    );
    expect(result.findings.filter((finding) => finding.type === "unusual_swing")).toHaveLength(0);
  });

  it("rejects a swing below the percent threshold", () => {
    const result = buildComparison(
      dataset("last.csv", [["T1", "Threshold", 100, 500]]),
      dataset("this.csv", [["T1", "Threshold", 129, 500]]),
    );
    expect(result.findings.filter((finding) => finding.type === "unusual_swing")).toHaveLength(0);
  });

  it("raises a stockout alert just under 3 days and not at 3 days", () => {
    const justUnder = buildComparison(
      dataset("last.csv", [["S1", "Under", 49, 100]]),
      dataset("this.csv", [["S1", "Under", 49, 20.99]]),
    );
    expect(
      justUnder.findings.filter((finding) => finding.type === "stockout_risk"),
    ).toHaveLength(1);

    const atThree = buildComparison(
      dataset("last.csv", [["S2", "At", 49, 100]]),
      dataset("this.csv", [["S2", "At", 49, 21]]),
    );
    expect(atThree.findings.filter((finding) => finding.type === "stockout_risk")).toHaveLength(0);
  });

  it("orders findings by descending severity", () => {
    const result = demoResult();
    const severities = result.findings.map((finding) => finding.severity);
    expect(severities).toEqual([...severities].sort((a, b) => b - a));
  });

  it("breaks ties by code units, not by machine locale", () => {
    const result = buildComparison(
      dataset("last.csv", [
        ["b2", "Lower", 10, 2],
        ["A1", "Upper", 10, 2],
      ]),
      dataset("this.csv", [
        ["b2", "Lower", 10, 2],
        ["A1", "Upper", 10, 2],
      ]),
    );
    expect(result.findings.map((finding) => finding.sku)).toEqual(["A1", "b2"]);
  });
});

describe("finding ids", () => {
  it("is opaque, stable, and type-specific", () => {
    const id = makeFindingId("A17", "stockout_risk");
    expect(id).toMatch(/^f_[0-9a-f]{8}$/);
    expect(id).not.toContain("A17");
    expect(makeFindingId("A17", "stockout_risk")).toBe(id);
    expect(makeFindingId("A17", "unusual_swing")).not.toBe(id);
    expect(makeFindingId(" a17 ", "stockout_risk")).toBe(id);
  });
});

describe("threshold constants", () => {
  it("match the requirement", () => {
    expect(STOCKOUT_COVERAGE_THRESHOLD_DAYS).toBe(3);
    expect(SWING_MIN_UNITS).toBe(5);
    expect(SWING_MIN_PERCENT).toBe(30);
  });
});
