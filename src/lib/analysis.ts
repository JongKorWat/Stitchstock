import { formatCoverage, formatDelta, formatPercent } from "./format";
import { normaliseSku } from "./sku";
import type {
  AlertType,
  ComparisonResult,
  ComparisonRow,
  Dataset,
  Finding,
  SkuRow,
  SkuStatus,
} from "./types";

export const STOCKOUT_COVERAGE_THRESHOLD_DAYS = 3;
export const SWING_MIN_UNITS = 5;
export const SWING_MIN_PERCENT = 30;

/**
 * Sales change in percent.
 * `lastSold === 0` has no defined percentage, so it returns null (rendered N/A).
 */
export function salesChangePercent(lastSold: number, thisSold: number): number | null {
  if (lastSold === 0) return null;
  return ((thisSold - lastSold) / lastSold) * 100;
}

/**
 * Days of stock left at this week's daily run rate.
 * `unitsSold === 0` has no run rate, so it returns null (rendered N/A).
 */
export function stockCoverageDays(onHand: number, unitsSold: number): number | null {
  if (unitsSold === 0) return null;
  return onHand / (unitsSold / 7);
}

/** FNV-1a, 32-bit. Used only to make finding references opaque, not for security. */
function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function makeFindingId(sku: string, type: AlertType): string {
  return `f_${fnv1a(`${type}:${normaliseSku(sku)}`)}`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function stockoutSeverity(coverageDays: number): number {
  return round1(100 - coverageDays * 10);
}

function swingSeverity(changePct: number): number {
  return round1(50 + Math.min(49, Math.abs(changePct) / 4));
}

function buildStockoutFinding(row: SkuRow, coverageDays: number, last: SkuRow | null): Finding {
  return {
    findingId: makeFindingId(row.sku, "stockout_risk"),
    type: "stockout_risk",
    sku: row.sku,
    name: row.name,
    status: last === null ? "new" : "matched",
    severity: stockoutSeverity(coverageDays),
    metrics: {
      unitsSoldLast: last?.unitsSold ?? null,
      unitsSoldThis: row.unitsSold,
      onHandThis: row.onHand,
      deltaUnits: last === null ? null : row.unitsSold - last.unitsSold,
      changePct: last === null ? null : salesChangePercent(last.unitsSold, row.unitsSold),
      coverageDays,
    },
    rule: {
      heading: "Coverage is below the 3-day line",
      expression: `${row.onHand} on hand ÷ (${row.unitsSold} sold ÷ 7) = ${formatCoverage(coverageDays)}`,
      threshold: "Alert when coverage < 3 days",
    },
    rowNumbers: { last: last?.rowNumber ?? null, current: row.rowNumber },
  };
}

function buildSwingFinding(
  row: SkuRow,
  last: SkuRow,
  changePct: number,
  coverageDays: number | null,
): Finding {
  const delta = row.unitsSold - last.unitsSold;
  return {
    findingId: makeFindingId(row.sku, "unusual_swing"),
    type: "unusual_swing",
    sku: row.sku,
    name: row.name,
    status: "matched",
    severity: swingSeverity(changePct),
    metrics: {
      unitsSoldLast: last.unitsSold,
      unitsSoldThis: row.unitsSold,
      onHandThis: row.onHand,
      deltaUnits: delta,
      changePct,
      coverageDays,
    },
    rule: {
      heading: delta > 0 ? "Sales jumped far outside the usual range" : "Sales dropped sharply",
      expression: `${last.unitsSold} → ${row.unitsSold} units (${formatDelta(delta)}); ${formatPercent(changePct)}`,
      threshold: "Alert when |Δ units| ≥ 5 and |change| ≥ 30%",
    },
    rowNumbers: { last: last.rowNumber, current: row.rowNumber },
  };
}

function compareCodeUnits(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Locale-independent so the same input produces the same order on every machine. */
function sortFindings(findings: Finding[]): Finding[] {
  return [...findings].sort(
    (a, b) =>
      b.severity - a.severity ||
      compareCodeUnits(normaliseSku(a.sku), normaliseSku(b.sku)) ||
      compareCodeUnits(a.type, b.type),
  );
}

/**
 * Compares two parsed weeks.
 *
 * SKUs present in one file only are classified `new` or `missing` and are
 * never zero-filled. Alerts are deterministic and ordered by severity.
 */
export function buildComparison(lastWeek: Dataset, thisWeek: Dataset): ComparisonResult {
  const lastBySku = new Map<string, SkuRow>();
  for (const row of lastWeek.rows) lastBySku.set(normaliseSku(row.sku), row);

  const thisBySku = new Map<string, SkuRow>();
  for (const row of thisWeek.rows) thisBySku.set(normaliseSku(row.sku), row);

  const keys: string[] = [];
  const pushed = new Set<string>();
  for (const row of thisWeek.rows) {
    const key = normaliseSku(row.sku);
    if (!pushed.has(key)) {
      pushed.add(key);
      keys.push(key);
    }
  }
  for (const row of lastWeek.rows) {
    const key = normaliseSku(row.sku);
    if (!pushed.has(key) && !thisBySku.has(key)) {
      pushed.add(key);
      keys.push(key);
    }
  }

  const items: ComparisonRow[] = [];
  const allFindings: Finding[] = [];

  for (const key of keys) {
    const current = thisBySku.get(key) ?? null;
    const last = lastBySku.get(key) ?? null;
    if (current === null && last === null) continue;

    const status: SkuStatus = current !== null && last !== null ? "matched" : current !== null ? "new" : "missing";
    const changePct = current !== null && last !== null ? salesChangePercent(last.unitsSold, current.unitsSold) : null;
    const coverageDays = current !== null ? stockCoverageDays(current.onHand, current.unitsSold) : null;

    const findings: Finding[] = [];
    if (current !== null && coverageDays !== null && coverageDays < STOCKOUT_COVERAGE_THRESHOLD_DAYS) {
      findings.push(buildStockoutFinding(current, coverageDays, last));
    }
    if (current !== null && last !== null && last.unitsSold > 0 && changePct !== null) {
      const delta = current.unitsSold - last.unitsSold;
      if (Math.abs(delta) >= SWING_MIN_UNITS && Math.abs(changePct) >= SWING_MIN_PERCENT) {
        findings.push(buildSwingFinding(current, last, changePct, coverageDays));
      }
    }

    const sorted = sortFindings(findings);
    allFindings.push(...sorted);

    items.push({
      sku: current?.sku ?? last?.sku ?? key,
      name: current?.name ?? last?.name ?? "",
      status,
      last,
      current,
      changePct,
      coverageDays,
      findings: sorted,
      primaryFinding: sorted[0] ?? null,
    });
  }

  const findings = sortFindings(allFindings);

  return {
    lastFileName: lastWeek.fileName,
    thisFileName: thisWeek.fileName,
    items,
    findings,
    summary: {
      totalSkus: items.length,
      matched: items.filter((item) => item.status === "matched").length,
      newSkus: items.filter((item) => item.status === "new").length,
      missingSkus: items.filter((item) => item.status === "missing").length,
      stockoutRisks: findings.filter((finding) => finding.type === "stockout_risk").length,
      unusualSwings: findings.filter((finding) => finding.type === "unusual_swing").length,
    },
  };
}
