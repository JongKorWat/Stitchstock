import { describe, expect, it } from "vitest";
import { parseCsvFile } from "@/lib/csv";

describe("parseCsvFile", () => {
  it("handles a UTF-8 BOM and a quoted comma", () => {
    const text = '\uFEFFsku,name,units_sold,on_hand\r\nA1,"Box, large",3,10\r\n';
    const parsed = parseCsvFile(text, "bom.csv");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.dataset.fileName).toBe("bom.csv");
    expect(parsed.dataset.rows).toEqual([
      { sku: "A1", name: "Box, large", unitsSold: 3, onHand: 10, rowNumber: 2 },
    ]);
  });

  it("reports a missing required column at the header row", () => {
    const parsed = parseCsvFile("sku,name,units_sold\nA1,Box,3\n", "missing-column.csv");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues).toEqual([
      {
        fileName: "missing-column.csv",
        row: 1,
        column: "on_hand",
        code: "MISSING_COLUMN",
        message: 'Missing required column "on_hand" in the header row.',
      },
    ]);
  });

  it("reports the duplicate row and the first occurrence", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\nA1,Box,3,10\nB2,Label,1,2\nA1,Box again,4,9\n",
      "duplicate.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues).toHaveLength(1);
    expect(parsed.issues[0]).toMatchObject({
      fileName: "duplicate.csv",
      row: 4,
      column: "sku",
      code: "DUPLICATE_SKU",
    });
    expect(parsed.issues[0]?.message).toContain("row 2");
  });

  it("treats case and surrounding spaces as the same SKU", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\nA1,Box,3,10\n a1 ,Box again,4,9\n",
      "duplicate-case.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]?.code).toBe("DUPLICATE_SKU");
    expect(parsed.issues[0]?.row).toBe(3);
  });

  it("rejects a negative count with its row and column", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\nA1,Box,3,10\nB2,Label,-5,2\n",
      "negative.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]).toMatchObject({
      fileName: "negative.csv",
      row: 3,
      column: "units_sold",
      code: "NEGATIVE_NUMBER",
      value: "-5",
    });
  });

  it("rejects a decimal or thousands-separated count", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\nA1,Box,12.5,10\n",
      "decimal.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]).toMatchObject({
      fileName: "decimal.csv",
      row: 2,
      column: "units_sold",
      code: "INVALID_NUMBER",
      value: "12.5",
    });
  });

  it("rejects an empty sku and an empty name with rows", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\n,Box,3,10\nB2,,1,2\n",
      "empty-values.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues.map((issue) => [issue.code, issue.row, issue.column])).toEqual([
      ["MISSING_SKU", 2, "sku"],
      ["MISSING_NAME", 3, "name"],
    ]);
  });

  it("reports a header-only file", () => {
    const parsed = parseCsvFile("sku,name,units_sold,on_hand\n", "empty.csv");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]).toMatchObject({ fileName: "empty.csv", row: 2, code: "EMPTY_FILE" });
  });

  it("reports a completely empty file", () => {
    const parsed = parseCsvFile("", "zero.csv");
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]).toMatchObject({ fileName: "zero.csv", row: 2, code: "EMPTY_FILE" });
  });

  it("reports an unquoted comma as a misaligned row", () => {
    const parsed = parseCsvFile(
      "sku,name,units_sold,on_hand\nA1,Box, large,3,10\n",
      "misaligned.csv",
    );
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.issues[0]).toMatchObject({
      fileName: "misaligned.csv",
      row: 2,
      code: "MISALIGNED_ROW",
    });
  });

  it("accepts Windows line endings and surrounding whitespace", () => {
    const parsed = parseCsvFile("sku,name,units_sold,on_hand\r\n A1 , Box , 3 , 10 \r\n", "crlf.csv");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.dataset.rows[0]).toEqual({
      sku: "A1",
      name: "Box",
      unitsSold: 3,
      onHand: 10,
      rowNumber: 2,
    });
  });
});
