/** Display-only rounding. Calculations keep full precision. */

export function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "N/A";
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded)
    ? rounded.toFixed(0)
    : rounded.toFixed(1);
  return `${rounded > 0 ? "+" : ""}${text}%`;
}

export function formatCoverage(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "N/A";
  const rounded = value < 1 ? Math.round(value * 100) / 100 : Math.round(value * 10) / 10;
  const text =
    rounded < 1
      ? rounded.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")
      : Number.isInteger(rounded)
        ? rounded.toFixed(0)
        : rounded.toFixed(1);
  return `${text} ${rounded === 1 ? "day" : "days"}`;
}

export function formatDelta(value: number | null): string {
  if (value === null) return "N/A";
  return `${value > 0 ? "+" : ""}${value} units`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}
