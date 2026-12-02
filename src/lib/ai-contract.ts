import { z } from "zod";
import { ACTION_CODES, type ActionCode } from "./actions";
import type { Finding } from "./types";

export const MAX_AI_FINDINGS = 10;
export const MAX_AI_PICKS = 3;

export const AiFindingSchema = z.object({
  finding_id: z.string().regex(/^f_[0-9a-f]{8}$/),
  type: z.enum(["stockout_risk", "unusual_swing"]),
  units_sold_last: z.number().int().min(0).nullable(),
  units_sold_this: z.number().int().min(0),
  on_hand_this: z.number().int().min(0),
  delta_units: z.number().int().nullable(),
  change_pct: z.number().nullable(),
  coverage_days: z.number().nullable(),
  severity: z.number(),
});

export const AiRequestSchema = z.object({
  findings: z.array(AiFindingSchema).min(1).max(MAX_AI_FINDINGS),
});

export type AiFinding = z.infer<typeof AiFindingSchema>;
export type AiRequest = z.infer<typeof AiRequestSchema>;

export const TriagePickSchema = z.object({
  finding_id: z.string(),
  rank: z.number().int().min(1).max(MAX_AI_PICKS),
  action_code: z.string(),
});

export const TriageResponseSchema = z.object({
  picks: z.array(TriagePickSchema).max(MAX_AI_PICKS),
});

export type TriagePick = {
  findingId: string;
  rank: number;
  actionCode: ActionCode;
};

export type TriageValidation =
  | { ok: true; picks: TriagePick[] }
  | {
      ok: false;
      reason:
        | "INVALID_SHAPE"
        | "UNKNOWN_FINDING_ID"
        | "UNKNOWN_ACTION_CODE"
        | "DUPLICATE_FINDING_ID"
        | "DUPLICATE_RANK";
    };

function round1(value: number | null): number | null {
  return value === null ? null : Math.round(value * 10) / 10;
}

export function isActionCode(value: string): value is ActionCode {
  return (ACTION_CODES as readonly string[]).includes(value);
}

/**
 * Builds the only payload that may leave the browser: no SKU, name, file name,
 * or row number, at most 10 findings, already ordered by severity.
 */
export function toAiPayload(findings: Finding[], limit = MAX_AI_FINDINGS): AiRequest {
  return {
    findings: findings.slice(0, limit).map((finding) => ({
      finding_id: finding.findingId,
      type: finding.type,
      units_sold_last: finding.metrics.unitsSoldLast,
      units_sold_this: finding.metrics.unitsSoldThis,
      on_hand_this: finding.metrics.onHandThis,
      delta_units: finding.metrics.deltaUnits,
      change_pct: round1(finding.metrics.changePct),
      coverage_days: round1(finding.metrics.coverageDays),
      severity: Math.round(finding.severity * 10) / 10,
    })),
  };
}

/**
 * Validates a model response against the submitted findings. The model may only
 * choose existing findings and allowed action codes; anything else fails closed.
 */
export function validateTriageResponse(raw: unknown, allowedFindingIds: readonly string[]): TriageValidation {
  const parsed = TriageResponseSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "INVALID_SHAPE" };

  const allowed = new Set(allowedFindingIds);
  const seenIds = new Set<string>();
  const seenRanks = new Set<number>();
  const picks: TriagePick[] = [];

  for (const pick of parsed.data.picks) {
    if (!allowed.has(pick.finding_id)) return { ok: false, reason: "UNKNOWN_FINDING_ID" };
    if (seenIds.has(pick.finding_id)) return { ok: false, reason: "DUPLICATE_FINDING_ID" };
    if (!isActionCode(pick.action_code)) return { ok: false, reason: "UNKNOWN_ACTION_CODE" };
    if (seenRanks.has(pick.rank)) return { ok: false, reason: "DUPLICATE_RANK" };

    seenIds.add(pick.finding_id);
    seenRanks.add(pick.rank);
    picks.push({ findingId: pick.finding_id, rank: pick.rank, actionCode: pick.action_code });
  }

  picks.sort((a, b) => a.rank - b.rank);
  return { ok: true, picks };
}
