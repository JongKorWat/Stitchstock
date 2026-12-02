"use client";

import type { KeyboardEvent } from "react";
import type { TriagePick } from "@/lib/ai-contract";
import { formatCoverage, formatDelta, formatPercent } from "@/lib/format";
import { computeRankDeltas } from "@/lib/rank-delta";
import { orderFindings, resolveAction } from "@/lib/triage-view";
import type { Finding } from "@/lib/types";

type Props = {
  findings: Finding[];
  aiPicks: TriagePick[];
  selectedId: string | null;
  onSelect: (findingId: string) => void;
};

function metricLine(finding: Finding) {
  const { coverageDays, unitsSoldThis, onHandThis, unitsSoldLast, changePct, deltaUnits } =
    finding.metrics;

  if (finding.type === "stockout_risk") {
    return (
      <>
        <strong>{formatCoverage(coverageDays)}</strong> of stock left ·{" "}
        {unitsSoldThis} sold · {onHandThis} on hand
      </>
    );
  }

  return (
    <>
      <strong>{formatPercent(changePct)}</strong> · {unitsSoldLast} → {unitsSoldThis} units ·{" "}
      {formatDelta(deltaUnits)}
    </>
  );
}

function handleArrowKeys(event: KeyboardEvent<HTMLUListElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
  if (!keys.includes(event.key)) return;

  const buttons = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-alert]"),
  );
  const active = document.activeElement;
  const index = buttons.findIndex((button) => button === active);
  if (index === -1) return;

  event.preventDefault();
  let next = index;
  if (event.key === "ArrowDown") next = Math.min(buttons.length - 1, index + 1);
  if (event.key === "ArrowUp") next = Math.max(0, index - 1);
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = buttons.length - 1;
  buttons[next]?.focus();
}

export function PriorityList({ findings, aiPicks, selectedId, onSelect }: Props) {
  if (findings.length === 0) {
    return (
      <p className="emptyState">
        No stockout risks or unusual swings this week. Open the full table below to check
        new and missing SKUs.
      </p>
    );
  }

  const ordered = orderFindings(findings, aiPicks);
  const ranks = new Map(aiPicks.map((pick) => [pick.findingId, pick.rank]));
  const deltas = new Map(
    computeRankDeltas(findings, aiPicks).map((delta) => [delta.findingId, delta]),
  );

  return (
    <ul className="alertList" aria-label="Priority check list" onKeyDown={handleArrowKeys}>
      {ordered.map((finding, index) => {
        const action = resolveAction(finding, aiPicks);
        const rank = ranks.get(finding.findingId);
        const selected = selectedId === finding.findingId;
        const delta = aiPicks.length > 0 ? deltas.get(finding.findingId) : undefined;

        return (
          <li key={finding.findingId}>
            <button
              type="button"
              className="alertRow"
              data-alert
              data-finding-id={finding.findingId}
              onClick={() => onSelect(finding.findingId)}
              aria-current={selected ? "true" : undefined}
              aria-expanded={selected}
              aria-controls="evidence-panel"
            >
              <span className="alertRank" data-ai={rank !== undefined} aria-hidden="true">
                {index + 1}
              </span>
              <span className="alertMain">
                <span className="alertTop">
                  <span className="alertSku">{finding.sku}</span>
                  <span className="alertName">{finding.name}</span>
                  <span
                    className={
                      finding.type === "stockout_risk" ? "chip chipStockout" : "chip chipSwing"
                    }
                  >
                    {finding.type === "stockout_risk" ? "Stockout risk" : "Unusual swing"}
                  </span>
                  {delta ? (
                    <span className="rankDelta" data-movement={delta.movement}>
                      <span className="rankDeltaBadge" aria-hidden="true">
                        {delta.badge}
                      </span>
                      {delta.fromTo ? (
                        <span className="rankDeltaFrom" aria-hidden="true">
                          {delta.fromTo}
                        </span>
                      ) : null}
                      <span className="visuallyHidden">{`Rank ${delta.label}`}</span>
                    </span>
                  ) : null}
                </span>
                <span className="alertMetric">{metricLine(finding)}</span>
              </span>
              <span className="alertSide">
                <span className="alertAction">{action.label}</span>
                <span className={action.source === "ai" ? "badge badgeAi" : "badge badgeRule"}>
                  {action.source === "ai" ? "AI pick" : "Rule-based"}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
