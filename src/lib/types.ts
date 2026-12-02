export const REQUIRED_COLUMNS = ["sku", "name", "units_sold", "on_hand"] as const;
export type RequiredColumn = (typeof REQUIRED_COLUMNS)[number];

export type SkuRow = {
  /** SKU as written in the file, trimmed. Matching uses a normalised key. */
  sku: string;
  name: string;
  unitsSold: number;
  onHand: number;
  /** 1-based record number in the file, header included (first data row = 2). */
  rowNumber: number;
};

export type Dataset = {
  fileName: string;
  rows: SkuRow[];
};

export type SkuStatus = "matched" | "new" | "missing";

export type AlertType = "stockout_risk" | "unusual_swing";

export type FindingMetrics = {
  unitsSoldLast: number | null;
  unitsSoldThis: number;
  onHandThis: number;
  deltaUnits: number | null;
  changePct: number | null;
  coverageDays: number | null;
};

export type Finding = {
  /** Anonymous, deterministic reference: f_ + 8 hex characters. */
  findingId: string;
  type: AlertType;
  sku: string;
  name: string;
  status: SkuStatus;
  severity: number;
  metrics: FindingMetrics;
  rule: {
    heading: string;
    expression: string;
    threshold: string;
  };
  rowNumbers: {
    last: number | null;
    current: number | null;
  };
};

export type ComparisonRow = {
  sku: string;
  name: string;
  status: SkuStatus;
  last: SkuRow | null;
  current: SkuRow | null;
  changePct: number | null;
  coverageDays: number | null;
  findings: Finding[];
  primaryFinding: Finding | null;
};

export type ComparisonSummary = {
  totalSkus: number;
  matched: number;
  newSkus: number;
  missingSkus: number;
  stockoutRisks: number;
  unusualSwings: number;
};

export type ComparisonResult = {
  lastFileName: string;
  thisFileName: string;
  items: ComparisonRow[];
  findings: Finding[];
  summary: ComparisonSummary;
};
