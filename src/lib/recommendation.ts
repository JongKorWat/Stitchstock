import { ACTION_DESCRIPTIONS, ACTION_LABELS, type ActionCode } from "./actions";
import { formatCoverage, formatDelta, formatPercent } from "./format";
import type { Finding } from "./types";

export type Recommendation = {
  code: ActionCode;
  label: string;
  reason: string;
};

/**
 * Fixed, rule-based recommendation. It is the fallback whenever AI triage is
 * disabled or fails, and it is the source of the action label in every case.
 */
export function recommendAction(finding: Finding): Recommendation {
  const { coverageDays, changePct, deltaUnits } = finding.metrics;

  if (finding.type === "stockout_risk" && coverageDays !== null) {
    if (coverageDays < 1) {
      return {
        code: "reorder_urgent",
        label: ACTION_LABELS.reorder_urgent,
        reason: `About ${formatCoverage(coverageDays)} of stock remains at this week's run rate.`,
      };
    }
    return {
      code: "reorder_standard",
      label: ACTION_LABELS.reorder_standard,
      reason: `${formatCoverage(coverageDays)} of stock remains; the alert line is 3 days.`,
    };
  }

  if (finding.type === "unusual_swing") {
    const rising = (deltaUnits ?? 0) > 0;
    if (rising && coverageDays !== null && coverageDays < 7) {
      return {
        code: "expedite_supplier",
        label: ACTION_LABELS.expedite_supplier,
        reason: `Sales ${formatPercent(changePct)} (${formatDelta(deltaUnits)}) while only ${formatCoverage(coverageDays)} of stock remain.`,
      };
    }
    if (rising) {
      return {
        code: "investigate_demand_spike",
        label: ACTION_LABELS.investigate_demand_spike,
        reason: `Sales ${formatPercent(changePct)} (${formatDelta(deltaUnits)}). Confirm the cause before changing the order.`,
      };
    }
    if (coverageDays !== null && coverageDays > 30) {
      return {
        code: "promote_overstock",
        label: ACTION_LABELS.promote_overstock,
        reason: `Sales ${formatPercent(changePct)} (${formatDelta(deltaUnits)}) while ${formatCoverage(coverageDays)} of stock remain.`,
      };
    }
    return {
      code: "verify_stock_count",
      label: ACTION_LABELS.verify_stock_count,
      reason: `Sales ${formatPercent(changePct)} (${formatDelta(deltaUnits)}). Check the shelf count and listing before reordering.`,
    };
  }

  return {
    code: "verify_stock_count",
    label: ACTION_LABELS.verify_stock_count,
    reason: ACTION_DESCRIPTIONS.verify_stock_count,
  };
}
