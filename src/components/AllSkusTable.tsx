import { formatCoverage, formatPercent } from "@/lib/format";
import type { ComparisonRow } from "@/lib/types";

const STATUS_LABEL: Record<ComparisonRow["status"], string> = {
  matched: "Matched",
  new: "New",
  missing: "Missing",
};

export function AllSkusTable({ items }: { items: ComparisonRow[] }) {
  return (
    <details className="allSkus">
      <summary>
        All SKUs
        <span>{items.length} rows across both files</span>
      </summary>
      <div className="tableWrap">
        <table className="skuTable">
          <caption className="srOnly">
            Every SKU in either file. New and missing SKUs are never zero-filled.
          </caption>
          <thead>
            <tr>
              <th scope="col">SKU</th>
              <th scope="col">Product</th>
              <th scope="col">Status</th>
              <th scope="col">Sold last</th>
              <th scope="col">Sold this</th>
              <th scope="col">Change</th>
              <th scope="col">Coverage</th>
              <th scope="col">Alerts</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.sku}>
                <td className="mono">{item.sku}</td>
                <td>{item.name}</td>
                <td>
                  <span className={`status status${STATUS_LABEL[item.status]}`}>
                    {STATUS_LABEL[item.status]}
                  </span>
                </td>
                <td>{item.last ? item.last.unitsSold : "—"}</td>
                <td>{item.current ? item.current.unitsSold : "—"}</td>
                <td>{formatPercent(item.changePct)}</td>
                <td>{formatCoverage(item.coverageDays)}</td>
                <td>{item.findings.length > 0 ? item.findings.length : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
