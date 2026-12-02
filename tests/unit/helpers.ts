import { buildComparison } from "@/lib/analysis";
import { parseCsvFile } from "@/lib/csv";
import {
  DEMO_LAST_WEEK_CSV,
  DEMO_LAST_WEEK_FILE,
  DEMO_THIS_WEEK_CSV,
  DEMO_THIS_WEEK_FILE,
} from "@/lib/demo";
import type { ComparisonResult } from "@/lib/types";

export function demoComparison(): ComparisonResult {
  const last = parseCsvFile(DEMO_LAST_WEEK_CSV, DEMO_LAST_WEEK_FILE);
  const current = parseCsvFile(DEMO_THIS_WEEK_CSV, DEMO_THIS_WEEK_FILE);
  if (!last.ok || !current.ok) throw new Error("demo CSVs must parse");
  return buildComparison(last.dataset, current.dataset);
}
