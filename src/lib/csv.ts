import Papa from "papaparse";
import { normaliseSku } from "./sku";
import { REQUIRED_COLUMNS, type Dataset, type SkuRow } from "./types";

export type CsvIssueCode =
  | "MISSING_COLUMN"
  | "EMPTY_FILE"
  | "MISSING_SKU"
  | "MISSING_NAME"
  | "DUPLICATE_SKU"
  | "INVALID_NUMBER"
  | "NEGATIVE_NUMBER"
  | "MISALIGNED_ROW"
  | "PARSE_ERROR"
  | "TOO_MANY_ROWS";

export type CsvIssue = {
  fileName: string;
  /** 1-based record number in the file, header included. */
  row: number;
  column?: string;
  code: CsvIssueCode;
  message: string;
  value?: string;
};

export type ParseResult =
  | { ok: true; dataset: Dataset }
  | { ok: false; issues: CsvIssue[] };

const MAX_ROWS = 5000;

function issue(
  fileName: string,
  row: number,
  code: CsvIssueCode,
  message: string,
  extra: { column?: string; value?: string } = {},
): CsvIssue {
  return { fileName, row, code, message, ...extra };
}

function readCount(
  raw: unknown,
  fileName: string,
  row: number,
  column: "units_sold" | "on_hand",
): { value: number } | { issue: CsvIssue } {
  const text = String(raw ?? "").trim();
  if (text === "") {
    return {
      issue: issue(fileName, row, "INVALID_NUMBER", `${column} is empty; enter a whole number.`, {
        column,
      }),
    };
  }
  if (/^-\d+(\.\d+)?$/.test(text)) {
    return {
      issue: issue(fileName, row, "NEGATIVE_NUMBER", `${column} is negative; stock and sales cannot be negative.`, {
        column,
        value: text,
      }),
    };
  }
  if (!/^\d+$/.test(text)) {
    return {
      issue: issue(
        fileName,
        row,
        "INVALID_NUMBER",
        `${column} must be a whole number without separators or decimals.`,
        { column, value: text },
      ),
    };
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value)) {
    return {
      issue: issue(fileName, row, "INVALID_NUMBER", `${column} is too large to compare.`, {
        column,
        value: text,
      }),
    };
  }
  return { value };
}

/**
 * Parses one CSV export.
 *
 * Row numbers are record numbers with the header as row 1, so the first data
 * row is row 2. Every problem found is returned; nothing is silently dropped
 * or coerced.
 */
export function parseCsvFile(text: string, fileName: string): ParseResult {
  const clean = text.replace(/^\uFEFF/, "");
  if (clean.trim() === "") {
    return {
      ok: false,
      issues: [issue(fileName, 2, "EMPTY_FILE", "The file is empty; add a header row and data rows.")],
    };
  }
  const parsed = Papa.parse<Record<string, unknown>>(clean, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.replace(/^\uFEFF/, "").trim().toLowerCase(),
  });

  const issues: CsvIssue[] = [];
  const fields = (parsed.meta.fields ?? []).map((field) => field.trim().toLowerCase());

  for (const column of REQUIRED_COLUMNS) {
    if (!fields.includes(column)) {
      issues.push(
        issue(fileName, 1, "MISSING_COLUMN", `Missing required column "${column}" in the header row.`, {
          column,
        }),
      );
    }
  }
  if (issues.length > 0) return { ok: false, issues };

  if (parsed.data.length === 0) {
    issues.push(issue(fileName, 2, "EMPTY_FILE", "The file has a header but no data rows."));
    return { ok: false, issues };
  }

  if (parsed.data.length > MAX_ROWS) {
    issues.push(
      issue(fileName, MAX_ROWS + 2, "TOO_MANY_ROWS", `This build compares up to ${MAX_ROWS} rows per file.`),
    );
    return { ok: false, issues };
  }

  const rows: SkuRow[] = [];
  const seen = new Map<string, number>();

  parsed.data.forEach((record, index) => {
    const rowNumber = index + 2;
    const extra = record["__parsed_extra"];
    if (Array.isArray(extra) && extra.some((value) => String(value ?? "").trim() !== "")) {
      issues.push(
        issue(
          fileName,
          rowNumber,
          "MISALIGNED_ROW",
          "This row has more values than the header columns. Quote any value that contains a comma.",
        ),
      );
      return;
    }

    const skuText = String(record["sku"] ?? "").trim();
    if (skuText === "") {
      issues.push(issue(fileName, rowNumber, "MISSING_SKU", "sku is empty.", { column: "sku" }));
      return;
    }

    const nameText = String(record["name"] ?? "").trim();
    if (nameText === "") {
      issues.push(issue(fileName, rowNumber, "MISSING_NAME", "name is empty.", { column: "name" }));
      return;
    }

    const key = normaliseSku(skuText);
    const firstRow = seen.get(key);
    if (firstRow !== undefined) {
      issues.push(
        issue(
          fileName,
          rowNumber,
          "DUPLICATE_SKU",
          `SKU "${skuText}" already appears in row ${firstRow}. Each SKU must appear once per file.`,
          { column: "sku", value: skuText },
        ),
      );
      return;
    }

    const unitsSold = readCount(record["units_sold"], fileName, rowNumber, "units_sold");
    if ("issue" in unitsSold) {
      issues.push(unitsSold.issue);
      return;
    }
    const onHand = readCount(record["on_hand"], fileName, rowNumber, "on_hand");
    if ("issue" in onHand) {
      issues.push(onHand.issue);
      return;
    }

    seen.set(key, rowNumber);
    rows.push({
      sku: skuText,
      name: nameText,
      unitsSold: unitsSold.value,
      onHand: onHand.value,
      rowNumber,
    });
  });

  const parseError = parsed.errors.find((error) => error.type === "Delimiter");
  if (parseError) {
    issues.push(
      issue(
        fileName,
        2,
        "PARSE_ERROR",
        `The delimiter could not be detected: ${parseError.message}`,
      ),
    );
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, dataset: { fileName, rows } };
}
