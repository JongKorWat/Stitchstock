import { expect, test } from "@playwright/test";

const VALID_LAST = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,14,40
B04,"Recycled Notebook, A5",120,300
`;

const INVALID_THIS = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,28,6
B04,"Recycled Notebook, A5",12.5,290
`;

async function loadDemo(page: import("@playwright/test").Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Load demo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "What to check first" })).toBeVisible();
}

test("demo: A17 shows +100% and 1.5 days, with raw rows from both files", async ({ page }) => {
  await loadDemo(page);

  const summary = page.locator(".summaryGrid");
  await expect(summary.locator(".card", { hasText: "SKUs compared" }).locator(".cardValue")).toHaveText("8");
  await expect(summary.locator(".card", { hasText: "Stockout risks" }).locator(".cardValue")).toHaveText("4");
  await expect(summary.locator(".card", { hasText: "Unusual swings" }).locator(".cardValue")).toHaveText("4");
  await expect(summary.locator(".card", { hasText: "New / missing" }).locator(".cardValue")).toHaveText("1 / 1");

  const a17Rows = page.locator('button[data-alert]').filter({ hasText: "A17" });
  await expect(a17Rows).toHaveCount(2);
  await expect(a17Rows.first()).toContainText("1.5 days");
  await expect(a17Rows.nth(1)).toContainText("+100%");

  await a17Rows.first().click();

  const evidence = page.locator("#evidence-panel");
  await expect(evidence).toBeVisible();
  await expect(evidence).toContainText("A17 — Bamboo Cutlery Set");
  await expect(evidence).toContainText("last-week.csv · row 2");
  await expect(evidence).toContainText("this-week.csv · row 2");
  await expect(evidence).toContainText("A17,Bamboo Cutlery Set,14,40");
  await expect(evidence).toContainText("A17,Bamboo Cutlery Set,28,6");
  await expect(evidence).toContainText("6 on hand ÷ (28 sold ÷ 7) = 1.5 days");
  await expect(evidence).toContainText("reorder");

  await expect(a17Rows.first()).toHaveAttribute("aria-expanded", "true");
});

test("malformed CSV stops the comparison and names the file and row", async ({ page }) => {
  await page.goto("/");

  await page.locator("#last-week-file").setInputFiles({
    name: "last-week.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(VALID_LAST),
  });
  await page.locator("#this-week-file").setInputFiles({
    name: "broken-week.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(INVALID_THIS),
  });

  await page.locator(".intake").getByRole("button", { name: "Compare my CSVs" }).click();

  await expect(page.getByRole("heading", { name: "Nothing was compared" })).toBeVisible();
  const firstIssue = page.locator(".errorItem").first();
  await expect(firstIssue.locator(".errorFile")).toHaveText("broken-week.csv");
  await expect(firstIssue.locator(".errorRow")).toHaveText("row 3");
  await expect(firstIssue).toContainText("units_sold");
  await expect(firstIssue).toContainText("12.5");
  await expect(page.getByRole("heading", { name: "What to check first" })).toHaveCount(0);
});

test("AI preview shows anonymous payload and falls back to rule-based", async ({ page }) => {
  await loadDemo(page);

  await page.getByRole("button", { name: "AI triage", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const payloadText = await dialog.locator(".payload").innerText();
  expect(payloadText).toContain('"finding_id"');
  expect(payloadText).toContain('"stockout_risk"');
  expect(payloadText).toContain('"coverage_days"');
  expect(payloadText).not.toContain("A17");
  expect(payloadText).not.toContain("Bamboo");
  expect(payloadText).not.toContain("last-week.csv");

  await dialog.getByRole("button", { name: "Send to AI triage" }).click();

  await expect(dialog).toHaveCount(0);
  await expect(page.locator(".aiBarText")).toContainText("AI is off in this build");
  await expect(page.locator(".panelHeader .badge")).toHaveText("Rule-based");
  await expect(page.locator('button[data-alert]').first()).toContainText("Rule-based");
});

test("arrow keys move between alerts and Enter selects one", async ({ page }) => {
  await loadDemo(page);

  const rows = page.locator("button[data-alert]");
  const first = rows.nth(0);
  const second = rows.nth(1);

  await first.focus();
  await expect(first).toBeFocused();

  await page.keyboard.press("ArrowDown");
  await expect(second).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(second).toHaveAttribute("aria-current", "true");
  await expect(page.locator("#evidence-panel")).toBeVisible();
});

test("layout stays inside a 320 px viewport", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await loadDemo(page);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  await page.locator('button[data-alert]').first().click();
  await expect(page.locator("#evidence-panel")).toBeVisible();

  const overflowAfterEvidence = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowAfterEvidence).toBeLessThanOrEqual(1);
});
