import type { TriagePick } from "@/lib/ai-contract";
import { formatCoverage, formatDelta, formatPercent } from "@/lib/format";
import {
  computeRankDeltas,
  verifyInvariance,
  type MetricSnapshot,
  type RankDelta,
} from "@/lib/rank-delta";
import { recommendAction } from "@/lib/recommendation";
import { orderFindings, resolveAction } from "@/lib/triage-view";
import type { Finding } from "@/lib/types";

type Props = {
  findings: Finding[];
  aiPicks: TriagePick[];
  /** The seven numbers per finding captured before the AI request. */
  snapshot?: MetricSnapshot[];
  selectedId?: string | null;
};

function metricText(finding: Finding): string {
  const { coverageDays, unitsSoldThis, unitsSoldLast, onHandThis, changePct, deltaUnits } =
    finding.metrics;
  if (finding.type === "stockout_risk") {
    return `${formatCoverage(coverageDays)} left · ${unitsSoldThis} sold · ${onHandThis} on hand`;
  }
  return `${formatPercent(changePct)} · ${unitsSoldLast ?? "N/A"} → ${unitsSoldThis} units · ${formatDelta(deltaUnits)}`;
}

function TypeChip({ finding }: { finding: Finding }) {
  return (
    <span className={finding.type === "stockout_risk" ? "chip chipStockout" : "chip chipSwing"}>
      {finding.type === "stockout_risk" ? "Stockout risk" : "Unusual swing"}
    </span>
  );
}

function DeltaBadge({ delta }: { delta: RankDelta }) {
  return (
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
  );
}

type RowProps = {
  finding: Finding;
  position: number;
  actionLabel: string;
  delta?: RankDelta;
  changed: boolean;
  identical: boolean;
  selected: boolean;
  showDelta: boolean;
};

function RankRow({
  finding,
  position,
  actionLabel,
  delta,
  changed,
  identical,
  selected,
  showDelta,
}: RowProps) {
  return (
    <li
      className="rankRow"
      data-changed={changed ? "true" : undefined}
      data-finding-id={finding.findingId}
      aria-current={selected ? "true" : undefined}
    >
      <span className="rankNum">{position}</span>
      <span className="rankHead">
        <span className="rankSku">{finding.sku}</span>
        <TypeChip finding={finding} />
      </span>
      <span className="rankMetric">{metricText(finding)}</span>
      <span className="rankAction">{actionLabel}</span>
      {showDelta ? (
        <>
          {identical ? (
            <span className="rankSame" title="Same numbers as the rule-based row">
              ≡ same numbers
            </span>
          ) : (
            <span className="rankChanged">≠ numbers differ — invariant failed</span>
          )}
          {changed ? <span className="rankChanged">Action changed</span> : null}
          {delta ? <DeltaBadge delta={delta} /> : null}
        </>
      ) : null}
    </li>
  );
}

/** Read-only proof that AI triage changed the order and action labels, not the numbers. */
export function RankCompare({ findings, aiPicks, snapshot, selectedId = null }: Props) {
  const deltas = computeRankDeltas(findings, aiPicks);
  const deltaById = new Map(deltas.map((delta) => [delta.findingId, delta]));
  const report = verifyInvariance(findings, aiPicks, snapshot);
  const identical = new Set(report.identicalFindingIds);
  const ruleOrder = orderFindings(findings, []);
  const aiOrder = orderFindings(findings, aiPicks);

  return (
    <section className="rankCompare" aria-labelledby="rank-compare-title">
      <div className="invarianceStrip" data-holds={report.holds}>
        <p className="invarianceHeadline" id="rank-compare-title">
          {report.headline}
        </p>
        <ul className="invarianceStats">
          <li>
            <strong>{report.metricValuesCompared}</strong> metric values compared
          </li>
          <li>
            <strong>{report.positionsChanged}</strong> positions changed
          </li>
          <li>
            <strong>{report.actionCodesChanged}</strong> action{" "}
            {report.actionCodesChanged === 1 ? "code" : "codes"} changed
          </li>
          <li>
            <strong>{report.actionCodesAllowed ? "in enum" : "out of enum"}</strong> action codes
          </li>
        </ul>
      </div>

      <div className="rankCompareGrid">
        <div className="rankColumn" data-source="rule">
          <h3>Rule-based</h3>
          <p className="rankColumnSub">severity order</p>
          <ol className="rankList" aria-label="Rule-based order">
            {ruleOrder.map((finding, index) => (
              <RankRow
                key={finding.findingId}
                finding={finding}
                position={index + 1}
                actionLabel={recommendAction(finding).label}
                changed={false}
                identical={identical.has(finding.findingId)}
                selected={selectedId === finding.findingId}
                showDelta={false}
              />
            ))}
          </ol>
        </div>

        <div className="rankColumn" data-source="ai">
          <h3>AI-ranked</h3>
          <p className="rankColumnSub">accepted picks first, then severity</p>
          <ol className="rankList" aria-label="AI-ranked order">
            {aiOrder.map((finding, index) => (
              <RankRow
                key={finding.findingId}
                finding={finding}
                position={index + 1}
                actionLabel={resolveAction(finding, aiPicks).label}
                delta={deltaById.get(finding.findingId)}
                changed={deltaById.get(finding.findingId)?.actionChanged === true}
                identical={identical.has(finding.findingId)}
                selected={selectedId === finding.findingId}
                showDelta
              />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
