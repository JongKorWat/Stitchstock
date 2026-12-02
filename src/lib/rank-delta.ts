import { isActionCode, type TriagePick } from "./ai-contract";
import { recommendAction } from "./recommendation";
import { orderFindings, resolveAction } from "./triage-view";
import type { Finding } from "./types";

export type RankMovement = "up" | "down" | "same" | "new_top";

export type RankDelta = {
  findingId: string;
  sku: string;
  /** 1-based position in severity order. */
  ruleRank: number;
  /** 1-based position in the rendered order. */
  displayRank: number;
  /** Accepted pick rank, null when not picked. */
  aiRank: number | null;
  picked: boolean;
  movement: RankMovement;
  /** ruleRank - displayRank; positive = moved up. */
  places: number;
  /** "↑2" | "↓1" | "NEW TOP" | "UNCHANGED" */
  badge: string;
  /** "#3 → #1" when the position changed. */
  fromTo: string | null;
  /** Accessible sentence that states the movement in words. */
  label: string;
  /** AI action code differs from the rule recommendation. */
  actionChanged: boolean;
};

export type InvarianceReport = {
  findings: number;
  metricValuesCompared: number;
  numbersModified: number;
  positionsChanged: number;
  actionCodesChanged: number;
  actionCodesAllowed: boolean;
  holds: boolean;
  headline: string;
  /** Findings whose seven numbers are identical in the compared views. */
  identicalFindingIds: string[];
};

/** The seven numbers a finding contributes, captured before the AI request. */
export type MetricSnapshot = {
  findingId: string;
  values: (number | null)[];
};

const COMPARED_VALUES = 7;

function pluralPlaces(count: number): string {
  return count === 1 ? " place" : " places";
}

function positionsById(ordered: readonly Finding[]): Map<string, number> {
  return new Map(ordered.map((finding, index) => [finding.findingId, index + 1]));
}

export function computeRankDeltas(
  findings: readonly Finding[],
  aiPicks: readonly TriagePick[],
): RankDelta[] {
  const ruleRanks = positionsById(orderFindings(findings, []));
  const rendered = orderFindings(findings, aiPicks);
  const picks = new Map(aiPicks.map((pick) => [pick.findingId, pick]));

  return rendered.map((finding, index) => {
    const displayRank = index + 1;
    const ruleRank = ruleRanks.get(finding.findingId) ?? displayRank;
    const pick = picks.get(finding.findingId);
    const picked = pick !== undefined;
    const places = ruleRank - displayRank;
    const distance = Math.abs(places);

    let movement: RankMovement;
    let badge: string;
    let label: string;
    if (picked && displayRank === 1 && ruleRank !== 1) {
      movement = "new_top";
      badge = "NEW TOP";
      label = `became the top check, rule rank ${ruleRank} to AI rank 1`;
    } else if (places > 0) {
      movement = "up";
      badge = `↑${places}`;
      label = `moved up ${places}${pluralPlaces(places)}, rule rank ${ruleRank} to AI rank ${displayRank}`;
    } else if (places < 0) {
      movement = "down";
      badge = `↓${distance}`;
      label = `moved down ${distance}${pluralPlaces(distance)}, rule rank ${ruleRank} to AI rank ${displayRank}`;
    } else {
      movement = "same";
      badge = "UNCHANGED";
      label = `kept rule rank ${ruleRank}`;
    }

    return {
      findingId: finding.findingId,
      sku: finding.sku,
      ruleRank,
      displayRank,
      aiRank: pick?.rank ?? null,
      picked,
      movement,
      places,
      badge,
      fromTo: places !== 0 ? `#${ruleRank} → #${displayRank}` : null,
      label,
      actionChanged: resolveAction(finding, aiPicks).code !== recommendAction(finding).code,
    };
  });
}

function comparedValues(finding: Finding): (number | null)[] {
  const { unitsSoldLast, unitsSoldThis, onHandThis, deltaUnits, changePct, coverageDays } =
    finding.metrics;
  return [
    unitsSoldLast,
    unitsSoldThis,
    onHandThis,
    deltaUnits,
    changePct,
    coverageDays,
    finding.severity,
  ];
}

export function snapshotMetrics(findings: readonly Finding[]): MetricSnapshot[] {
  return orderFindings(findings, []).map((finding) => ({
    findingId: finding.findingId,
    values: comparedValues(finding),
  }));
}

export function verifyInvariance(
  findings: readonly Finding[],
  aiPicks: readonly TriagePick[],
  snapshot?: readonly MetricSnapshot[],
): InvarianceReport {
  const ruleOrder = orderFindings(findings, []);
  const renderedOrder = orderFindings(findings, aiPicks);
  const ruleById = new Map(ruleOrder.map((finding) => [finding.findingId, finding]));
  const snapshotById = new Map(
    (snapshot ?? []).map((entry) => [entry.findingId, entry.values]),
  );
  const ruleRanks = positionsById(ruleOrder);
  const displayRanks = positionsById(renderedOrder);
  const hasSnapshot = snapshot !== undefined && snapshot.length > 0;

  let numbersModified = 0;
  const identicalFindingIds: string[] = [];
  for (const rendered of renderedOrder) {
    const original = ruleById.get(rendered.findingId);
    const after = comparedValues(rendered);
    const before = hasSnapshot
      ? snapshotById.get(rendered.findingId)
      : original
        ? comparedValues(original)
        : undefined;

    if (!before) {
      numbersModified += after.length;
      continue;
    }

    let identical = true;
    for (let index = 0; index < COMPARED_VALUES; index += 1) {
      const a = before[index] ?? null;
      const b = after[index] ?? null;
      if (a === null && b === null) continue;
      if (!Object.is(a, b)) {
        numbersModified += 1;
        identical = false;
      }
    }
    if (identical) identicalFindingIds.push(rendered.findingId);
  }

  let positionsChanged = 0;
  for (const finding of findings) {
    if (ruleRanks.get(finding.findingId) !== displayRanks.get(finding.findingId)) {
      positionsChanged += 1;
    }
  }

  let actionCodesChanged = 0;
  for (const pick of aiPicks) {
    const finding = ruleById.get(pick.findingId);
    if (finding && pick.actionCode !== recommendAction(finding).code) actionCodesChanged += 1;
  }

  const actionCodesAllowed = aiPicks.every((pick) => isActionCode(pick.actionCode));
  const holds = numbersModified === 0 && actionCodesAllowed;
  const modifiedLabel = `${numbersModified} number${numbersModified === 1 ? "" : "s"} modified`;

  return {
    findings: findings.length,
    metricValuesCompared: findings.length * COMPARED_VALUES,
    numbersModified,
    positionsChanged,
    actionCodesChanged,
    actionCodesAllowed,
    holds,
    headline: holds
      ? `${modifiedLabel} · only priority order & allowed action codes changed`
      : `${modifiedLabel} — the invariant failed`,
    identicalFindingIds,
  };
}
