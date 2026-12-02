import type { TriagePick } from "@/lib/ai-contract";
import { formatCoverage, formatPercent } from "@/lib/format";
import { resolveAction } from "@/lib/triage-view";
import type { ComparisonResult, Finding, SkuRow } from "@/lib/types";
import { SparkIcon } from "./Icons";

type Props = {
  finding: Finding;
  comparison: ComparisonResult;
  aiPicks: TriagePick[];
};

function csvLine(row: SkuRow): string {
  const escape = (value: string) =>
    /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
  return [row.sku, escape(row.name), row.unitsSold, row.onHand].join(",");
}

export function EvidencePanel({ finding, comparison, aiPicks }: Props) {
  const action = resolveAction(finding, aiPicks);
  const item = comparison.items.find((candidate) =>
    candidate.findings.some((candidateFinding) => candidateFinding.findingId === finding.findingId),
  );
  const last = item?.last ?? null;
  const current = item?.current ?? null;
  const { coverageDays, changePct, unitsSoldLast, unitsSoldThis, onHandThis } = finding.metrics;

  const changeFormula =
    unitsSoldLast !== null && changePct !== null
      ? `(${unitsSoldThis} − ${unitsSoldLast}) ÷ ${unitsSoldLast} × 100 = ${formatPercent(changePct)}`
      : null;

  return (
    <section
      className="evidence"
      id="evidence-panel"
      aria-labelledby="evidence-title"
      tabIndex={-1}
    >
      <div className="evidenceHead">
        <div>
          <h3 className="evidenceTitle" id="evidence-title">
            <span>{finding.sku}</span> — {finding.name}
          </h3>
          <div className="evidenceMeta">
            <span
              className={finding.type === "stockout_risk" ? "chip chipStockout" : "chip chipSwing"}
            >
              {finding.type === "stockout_risk" ? "Stockout risk" : "Unusual swing"}
            </span>
            <span className="badge badgeSource">
              {finding.status === "matched"
                ? "Matched SKU"
                : finding.status === "new"
                  ? "New this week"
                  : "Missing this week"}
            </span>
          </div>
        </div>
        <p className="evidenceSource">
          {comparison.lastFileName} · row {finding.rowNumbers.last ?? "—"} →{" "}
          {comparison.thisFileName} · row {finding.rowNumbers.current ?? "—"}
        </p>
      </div>

      <div className="metricRow">
        <div className="metric">
          <p className="metricLabel">Change</p>
          <p className="metricValue">{formatPercent(changePct)}</p>
          <p className="metricSub">
            {unitsSoldLast === null ? "No last-week row" : `${unitsSoldLast} → ${unitsSoldThis} units`}
          </p>
        </div>
        <div className="metric">
          <p className="metricLabel">Coverage</p>
          <p className="metricValue">{formatCoverage(coverageDays)}</p>
          <p className="metricSub">{onHandThis} on hand at this week&apos;s run rate</p>
        </div>
        <div className="metric">
          <p className="metricLabel">Rows cited</p>
          <p className="metricValue">
            {finding.rowNumbers.last === null ? "1" : "2"}
          </p>
          <p className="metricSub">Record numbers, header included</p>
        </div>
      </div>

      <div className="compareTableWrap">
        <table className="compareTable">
          <caption className="srOnly">
            Last week and this week values with their source file and row number.
          </caption>
          <thead>
            <tr>
              <th scope="col">Field</th>
              <th scope="col">
                Last week
                <span>
                  {comparison.lastFileName} · row {finding.rowNumbers.last ?? "—"}
                </span>
              </th>
              <th scope="col">
                This week
                <span>
                  {comparison.thisFileName} · row {finding.rowNumbers.current ?? "—"}
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Units sold</td>
              <td>{last ? <strong>{last.unitsSold}</strong> : "—"}</td>
              <td>{current ? <strong>{current.unitsSold}</strong> : "—"}</td>
            </tr>
            <tr>
              <td>On hand</td>
              <td>{last ? last.onHand : "—"}</td>
              <td>{current ? <strong>{current.onHand}</strong> : "—"}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="formula">
        <p className="formulaLabel">How this alert was computed</p>
        <code>{finding.rule.expression}</code>
        {changeFormula && finding.type === "stockout_risk" ? (
          <code style={{ marginTop: 6 }}>{changeFormula}</code>
        ) : null}
        <p className="threshold">
          {finding.rule.threshold}. The calculation uses full precision; only display values are
          rounded.
        </p>
      </div>

      <div className="recommend" data-source={action.source}>
        <div className="recommendBody">
          <p className="recommendLabel">{action.label}</p>
          <p className="recommendReason">{action.reason}</p>
        </div>
        <span className={action.source === "ai" ? "badge badgeAi" : "badge badgeRule"}>
          {action.source === "ai" ? <SparkIcon size={12} /> : null}
          {action.source === "ai" ? "AI pick" : "Rule-based"}
        </span>
      </div>

      <div className="rawRows">
        {last ? (
          <div className="rawRow">
            <div className="rawRowHead">
              <span>
                {comparison.lastFileName} · row {last.rowNumber}
              </span>
              <span>last week</span>
            </div>
            <pre>{`sku,name,units_sold,on_hand\n${csvLine(last)}`}</pre>
          </div>
        ) : (
          <div className="rawRow">
            <div className="rawRowHead">
              <span>{comparison.lastFileName}</span>
              <span>last week</span>
            </div>
            <pre>No row: this SKU appears only in this week&apos;s file.</pre>
          </div>
        )}

        {current ? (
          <div className="rawRow">
            <div className="rawRowHead">
              <span>
                {comparison.thisFileName} · row {current.rowNumber}
              </span>
              <span>this week</span>
            </div>
            <pre>{`sku,name,units_sold,on_hand\n${csvLine(current)}`}</pre>
          </div>
        ) : (
          <div className="rawRow">
            <div className="rawRowHead">
              <span>{comparison.thisFileName}</span>
              <span>this week</span>
            </div>
            <pre>No row: this SKU appears only in last week&apos;s file.</pre>
          </div>
        )}
      </div>
    </section>
  );
}
