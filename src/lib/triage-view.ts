import { ACTION_DESCRIPTIONS, ACTION_LABELS, type ActionCode } from "./actions";
import type { TriagePick } from "./ai-contract";
import { recommendAction } from "./recommendation";
import { normaliseSku } from "./sku";
import type { Finding } from "./types";

export type ResolvedAction = {
  code: ActionCode;
  label: string;
  reason: string;
  source: "ai" | "rule";
};

/** AI picks reorder and relabel; the rule engine explains anything the AI did not pick. */
export function resolveAction(finding: Finding, aiPicks: readonly TriagePick[]): ResolvedAction {
  const pick = aiPicks.find((candidate) => candidate.findingId === finding.findingId);
  if (pick) {
    return {
      code: pick.actionCode,
      label: ACTION_LABELS[pick.actionCode],
      reason: ACTION_DESCRIPTIONS[pick.actionCode],
      source: "ai",
    };
  }
  const fallback = recommendAction(finding);
  return { ...fallback, source: "rule" };
}

function compareCodeUnits(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Same deterministic tie-break as the analysis sort: severity, SKU, then type. */
export function compareBySeverity(a: Finding, b: Finding): number {
  return (
    b.severity - a.severity ||
    compareCodeUnits(normaliseSku(a.sku), normaliseSku(b.sku)) ||
    compareCodeUnits(a.type, b.type)
  );
}

export function orderFindings(
  findings: readonly Finding[],
  aiPicks: readonly TriagePick[],
): Finding[] {
  const ranks = new Map(aiPicks.map((pick) => [pick.findingId, pick.rank]));
  return [...findings].sort((a, b) => {
    const rankA = ranks.get(a.findingId);
    const rankB = ranks.get(b.findingId);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB || compareBySeverity(a, b);
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return compareBySeverity(a, b);
  });
}
