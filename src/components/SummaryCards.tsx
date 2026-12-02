import { formatCount } from "@/lib/format";
import type { ComparisonSummary } from "@/lib/types";

export function SummaryCards({ summary }: { summary: ComparisonSummary }) {
  return (
    <div className="summaryGrid">
      <article className="card" data-tone="mint">
        <p className="cardLabel">SKUs compared</p>
        <p className="cardValue">{formatCount(summary.matched)}</p>
        <p className="cardFoot">
          {formatCount(summary.totalSkus)} in total across both files
        </p>
      </article>
      <article className="card" data-tone="danger">
        <p className="cardLabel">Stockout risks</p>
        <p className="cardValue">{formatCount(summary.stockoutRisks)}</p>
        <p className="cardFoot">Coverage under 3 days</p>
      </article>
      <article className="card" data-tone="warn">
        <p className="cardLabel">Unusual swings</p>
        <p className="cardValue">{formatCount(summary.unusualSwings)}</p>
        <p className="cardFoot">≥ 5 units and ≥ 30% change</p>
      </article>
      <article className="card">
        <p className="cardLabel">New / missing</p>
        <p className="cardValue">
          {formatCount(summary.newSkus)} / {formatCount(summary.missingSkus)}
        </p>
        <p className="cardFoot">Never zero-filled</p>
      </article>
    </div>
  );
}
