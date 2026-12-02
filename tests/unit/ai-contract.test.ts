import { describe, expect, it } from "vitest";
import {
  toAiPayload,
  validateTriageResponse,
  AiRequestSchema,
  MAX_AI_FINDINGS,
} from "@/lib/ai-contract";
import { demoComparison } from "./helpers";

const comparison = demoComparison();
const payload = toAiPayload(comparison.findings);

describe("toAiPayload", () => {
  it("caps the payload at ten findings", () => {
    expect(comparison.findings.length).toBe(8);
    const padded = [...comparison.findings, ...comparison.findings, ...comparison.findings];
    expect(toAiPayload(padded).findings).toHaveLength(MAX_AI_FINDINGS);
    expect(AiRequestSchema.safeParse(toAiPayload(padded)).success).toBe(true);
  });

  it("contains no SKU, product name, file name, or row number", () => {
    const json = JSON.stringify(payload);
    expect(json).not.toContain("A17");
    expect(json).not.toContain("Bamboo");
    expect(json).not.toContain("last-week.csv");
    expect(json).not.toContain("rowNumber");
    for (const finding of payload.findings) {
      expect(finding.finding_id).toMatch(/^f_[0-9a-f]{8}$/);
    }
  });

  it("is a valid request for the route", () => {
    expect(AiRequestSchema.safeParse(payload).success).toBe(true);
  });
});

describe("validateTriageResponse", () => {
  const ids = payload.findings.map((finding) => finding.finding_id);

  it("accepts up to three known ids with allowed codes", () => {
    const result = validateTriageResponse(
      {
        picks: [
          { finding_id: ids[0], rank: 1, action_code: "reorder_urgent" },
          { finding_id: ids[1], rank: 2, action_code: "investigate_demand_spike" },
        ],
      },
      ids,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.picks).toEqual([
      { findingId: ids[0], rank: 1, actionCode: "reorder_urgent" },
      { findingId: ids[1], rank: 2, actionCode: "investigate_demand_spike" },
    ]);
  });

  it("sorts picks by rank", () => {
    const result = validateTriageResponse(
      {
        picks: [
          { finding_id: ids[1], rank: 2, action_code: "pause_replenishment" },
          { finding_id: ids[0], rank: 1, action_code: "reorder_standard" },
        ],
      },
      ids,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.picks.map((pick) => pick.rank)).toEqual([1, 2]);
  });

  it("rejects an unknown finding id", () => {
    const result = validateTriageResponse(
      { picks: [{ finding_id: "f_deadbeef", rank: 1, action_code: "reorder_urgent" }] },
      ids,
    );
    expect(result).toEqual({ ok: false, reason: "UNKNOWN_FINDING_ID" });
  });

  it("rejects a disallowed action code", () => {
    const result = validateTriageResponse(
      { picks: [{ finding_id: ids[0], rank: 1, action_code: "delete_all_stock" }] },
      ids,
    );
    expect(result).toEqual({ ok: false, reason: "UNKNOWN_ACTION_CODE" });
  });

  it("rejects more than three picks", () => {
    const result = validateTriageResponse(
      {
        picks: [
          { finding_id: ids[0], rank: 1, action_code: "reorder_urgent" },
          { finding_id: ids[1], rank: 2, action_code: "reorder_urgent" },
          { finding_id: ids[2], rank: 3, action_code: "reorder_urgent" },
          { finding_id: ids[3], rank: 1, action_code: "reorder_urgent" },
        ],
      },
      ids,
    );
    expect(result).toEqual({ ok: false, reason: "INVALID_SHAPE" });
  });

  it("rejects duplicate finding ids", () => {
    const result = validateTriageResponse(
      {
        picks: [
          { finding_id: ids[0], rank: 1, action_code: "reorder_urgent" },
          { finding_id: ids[0], rank: 2, action_code: "pause_replenishment" },
        ],
      },
      ids,
    );
    expect(result).toEqual({ ok: false, reason: "DUPLICATE_FINDING_ID" });
  });

  it("rejects duplicate ranks", () => {
    const result = validateTriageResponse(
      {
        picks: [
          { finding_id: ids[0], rank: 1, action_code: "reorder_urgent" },
          { finding_id: ids[1], rank: 1, action_code: "pause_replenishment" },
        ],
      },
      ids,
    );
    expect(result).toEqual({ ok: false, reason: "DUPLICATE_RANK" });
  });

  it("rejects a malformed shape", () => {
    expect(validateTriageResponse({ picks: "nope" }, ids)).toEqual({
      ok: false,
      reason: "INVALID_SHAPE",
    });
  });
});
