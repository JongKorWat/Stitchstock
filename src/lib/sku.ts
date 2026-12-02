/** Matching key for a SKU across two files. Display keeps the file's own text. */
export function normaliseSku(sku: string): string {
  return sku.trim().toUpperCase();
}
