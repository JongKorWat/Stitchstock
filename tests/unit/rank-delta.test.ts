import { describe, expect, it } from "vitest";
import { ACTION_CODES, type ActionCode } from "@/lib/actions";
import type { TriagePick } from "@/lib/ai-contract";
import type { RankDelta } from "@/lib/rank-delta";
import {
  computeRankDeltas,
  snapshotMetrics,
  verifyInvariance,
} from "@/lib/rank-delta";
import { recommendAction } from "@/lib/recommendation";
import type { Finding } from "@/lib/types";
import { demoComparison } from "./helpers";

const findings = demoComparison().findings;

function at(index: number): Finding {
  const finding = findings[index];
  if (!finding) throw new Error(`demo finding ${index} is missing`);
  return finding;
}

function differentCode(current: ActionCode): ActionCode {
  return ACTION_CODES.find((code) => code !== current) ?? "verify_stock_count";
}

function pick(findingId: string, rank: number, actionCode: ActionCode): TriagePick {
  return { findingId, rank, actionCode };
}

function deltaFor(deltas: RankDelta[], findingId: string): RankDelta {
  const delta = deltas.find((candidate) => candidate.findingId === findingId);
  if (!delta) throw new Error(`no delta for ${findingId}`);
  return delta;
}

describe("computeRankDeltas", () => {
  it("keeps every badge UNCHANGED when no AI pick exists", () => {
    const deltas = computeRankDeltas(findings, []);

    expect(deltas).toHaveLength(findings.length);
    expect(deltas.map((delta) => delta.ruleRank)).toEqual(deltas.map((_, index) => index + 1));
    expect(deltas.map((delta) => delta.displayRank)).toEqual(deltas.map((_, index) => index + 1));
    for (const delta of deltas) {
      expect(delta.badge).toBe("UNCHANGED");
      expect(delta.fromTo).toBeNull();
      expect(delta.aiRank).toBeNull();
      expect(delta.picked).toBe(false);
      expect(delta.movement).toBe("same");
    }
  });

  it("marks a picked last-ranked alert as NEW TOP with its original position", () => {
    const last = at(findings.length - 1);
    const deltas = computeRankDeltas(findings, [pick(last.findingId, 1, "pause_replenishment")]);
    const top = deltaFor(deltas, last.findingId);

    expect(deltas[0]?.findingId).toBe(last.findingId);
    expect(top.ruleRank).toBe(findings.length);
    expect(top.displayRank).toBe(1);
    expect(top.aiRank).toBe(1);
    expect(top.picked).toBe(true);
    expect(top.movement).toBe("new_top");
    expect(top.badge).toBe("NEW TOP");
    expect(top.fromTo).toBe(`#${findings.length} → #1`);
    expect(top.label).toBe(`became the top check, rule rank ${findings.length} to AI rank 1`);
  });

  it("shows a down-arrow and the swapped positions when a top alert is pushed down", () => {
    const first = at(0);
    const last = at(findings.length - 1);
    const deltas = computeRankDeltas(findings, [
      pick(last.findingId, 1, "pause_replenishment"),
      pick(first.findingId, 2, "verify_stock_count"),
    ]);
    const pushed = deltaFor(deltas, first.findingId);

    expect(pushed.displayRank).toBe(2);
    expect(pushed.movement).toBe("down");
    expect(pushed.badge).toBe("↓1");
    expect(pushed.fromTo).toBe("#1 → #2");
    expect(pushed.label).toBe("moved down 1 place, rule rank 1 to AI rank 2");
  });

  it("shows an up-arrow for a picked alert that gains places without reaching the top", () => {
    const first = at(0);
    const fourth = at(3);
    const deltas = computeRankDeltas(findings, [
      pick(first.findingId, 1, "verify_stock_count"),
      pick(fourth.findingId, 2, "investigate_demand_spike"),
    ]);
    const gained = deltaFor(deltas, fourth.findingId);

    expect(gained.ruleRank).toBe(4);
    expect(gained.displayRank).toBe(2);
    expect(gained.movement).toBe("up");
    expect(gained.badge).toBe("↑2");
    expect(gained.fromTo).toBe("#4 → #2");
    expect(gained.label).toBe("moved up 2 places, rule rank 4 to AI rank 2");
  });

  it("shifts unpicked alerts down by the number of picks above them", () => {
    const last = at(findings.length - 1);
    const deltas = computeRankDeltas(findings, [pick(last.findingId, 1, "reorder_urgent")]);
    const second = deltaFor(deltas, at(1).findingId);

    expect(second.picked).toBe(false);
    expect(second.ruleRank).toBe(2);
    expect(second.displayRank).toBe(3);
    expect(second.movement).toBe("down");
    expect(second.badge).toBe("↓1");
  });

  it("reports whether the AI action differs from the rule recommendation", () => {
    const target = at(0);
    const rule = recommendAction(target).code;
    const changed = deltaFor(
      computeRankDeltas(findings, [pick(target.findingId, 1, differentCode(rule))]),
      target.findingId,
    );
    const kept = deltaFor(
      computeRankDeltas(findings, [pick(target.findingId, 1, rule)]),
      target.findingId,
    );

    expect(changed.actionChanged).toBe(true);
    expect(kept.actionChanged).toBe(false);
  });
});

describe("verifyInvariance", () => {
  it("compares seven numbers per finding and finds none modified", () => {
    const report = verifyInvariance(findings, []);

    expect(report.findings).toBe(findings.length);
    expect(report.metricValuesCompared).toBe(findings.length * 7);
    expect(report.numbersModified).toBe(0);
    expect(report.holds).toBe(true);
    expect(report.headline).toBe(
      "0 numbers modified · only priority order & allowed action codes changed",
    );
  });

  it("counts reordered positions and changed action codes, and keeps every code in the enum", () => {
    const last = at(findings.length - 1);
    const first = at(0);
    const third = at(2);
    const picks = [
      pick(last.findingId, 1, differentCode(recommendAction(last).code)),
      pick(first.findingId, 2, recommendAction(first).code),
      pick(third.findingId, 3, differentCode(recommendAction(third).code)),
    ];

    const report = verifyInvariance(findings, picks);
    const kept = deltaFor(computeRankDeltas(findings, picks), third.findingId);

    expect(report.numbersModified).toBe(0);
    expect(report.holds).toBe(true);
    expect(report.positionsChanged).toBe(findings.length - 1);
    expect(kept.movement).toBe("same");
    expect(report.actionCodesChanged).toBe(2);
    expect(report.actionCodesAllowed).toBe(true);
  });

  it("reports an action code outside the enum instead of passing it", () => {
    const first = at(0);
    const report = verifyInvariance(findings, [
      {
        ...pick(first.findingId, 1, "verify_stock_count"),
        actionCode: "delete_everything" as ActionCode,
      },
    ]);

    expect(report.actionCodesAllowed).toBe(false);
    expect(report.holds).toBe(false);
    expect(report.headline).toBe("0 numbers modified — the invariant failed");
  });

  it("counts a number that changed after the snapshot was taken", () => {
    const snapshot = snapshotMetrics(findings);
    const target = findings[2];
    const tampered = snapshot.map((entry) =>
      entry.findingId === target?.findingId
        ? { ...entry, values: [999, ...entry.values.slice(1)] }
        : entry,
    );

    const report = verifyInvariance(findings, [], tampered);

    expect(target).toBeDefined();
    expect(report.numbersModified).toBe(1);
    expect(report.holds).toBe(false);
    expect(report.headline).toBe("1 number modified — the invariant failed");
    expect(report.identicalFindingIds).not.toContain(target?.findingId);
    expect(report.identicalFindingIds).toHaveLength(findings.length - 1);
  });

  it("counts a null that became a number as a modification", () => {
    const snapshot = snapshotMetrics(findings);
    const target = findings[0];
    const tampered = snapshot.map((entry) =>
      entry.findingId === target?.findingId
        ? { ...entry, values: [null, ...entry.values.slice(1)] }
        : entry,
    );

    const report = verifyInvariance(findings, [], tampered);

    expect(report.numbersModified).toBe(1);
    expect(report.holds).toBe(false);
  });

  it("treats a null metric as identical to a null metric", () => {
    const oneSided = findings.map((finding) => ({
      ...finding,
      metrics: { ...finding.metrics, unitsSoldLast: null, changePct: null, deltaUnits: null },
    }));

    const report = verifyInvariance(oneSided, []);

    expect(report.metricValuesCompared).toBe(oneSided.length * 7);
    expect(report.numbersModified).toBe(0);
    expect(report.holds).toBe(true);
  });
});
