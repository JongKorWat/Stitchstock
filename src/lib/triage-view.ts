import { ACTION_DESCRIPTIONS, ACTION_LABELS, type ActionCode } from "./actions";
import type { TriagePick } from "./ai-contract";
import { recommendAction } from "./recommendation";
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

export function orderFindings(
  findings: readonly Finding[],
  aiPicks: readonly TriagePick[],
): Finding[] {
  const ranks = new Map(aiPicks.map((pick) => [pick.findingId, pick.rank]));
  return [...findings].sort((a, b) => {
    const rankA = ranks.get(a.findingId);
    const rankB = ranks.get(b.findingId);
    if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
    if (rankA !== undefined) return -1;
    if (rankB !== undefined) return 1;
    return b.severity - a.severity;
  });
}
