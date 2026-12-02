import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const VALID_LAST = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,14,40
B04,"Recycled Notebook, A5",120,300
`;

const INVALID_THIS = `sku,name,units_sold,on_hand
A17,Bamboo Cutlery Set,28,6
B04,"Recycled Notebook, A5",12.5,290
`;

async function loadDemo(page: Page) {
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
  await expect(page.locator(".rankDelta")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Compare: Rule-based vs AI-ranked" })).toHaveCount(0);
});

test("AI mode shows rank deltas and proves only the order and action codes changed", async ({
  page,
}) => {
  // The route is intercepted so this runs with no API key and no network call.
  await page.route("**/api/prioritize", async (route) => {
    const sent = route.request().postDataJSON() as { findings: { finding_id: string }[] };
    const ids = sent.findings.map((finding) => finding.finding_id);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        mode: "ai",
        model: "mock-claude-opus-5.5",
        picks: [
          // H66 (rule rank 8) to the top; F44 stockout (rank 1) down to 2.
          { finding_id: ids[ids.length - 1], rank: 1, action_code: "pause_replenishment" },
          { finding_id: ids[0], rank: 2, action_code: "verify_stock_count" },
          // A17 stockout (rank 3) keeps its rule action code on purpose.
          { finding_id: ids[2], rank: 3, action_code: "reorder_standard" },
        ],
      }),
    });
  });

  await loadDemo(page);
  await expect(page.locator(".rankDelta")).toHaveCount(0);

  await page.getByRole("button", { name: "AI triage", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Send to AI triage" }).click();
  await expect(dialog).toHaveCount(0);

  await expect(page.locator(".panelHeader .badge").last()).toHaveText("AI triage");
  await expect(page.locator(".aiBarText")).toContainText("0 numbers modified");

  const rows = page.locator("button[data-alert]");
  await expect(rows).toHaveCount(8);
  await expect(page.locator(".rankDelta")).toHaveCount(8);

  const topRow = rows.first();
  await expect(topRow).toContainText("H66");
  await expect(topRow.locator(".rankDelta")).toContainText("NEW TOP");
  await expect(topRow.locator(".rankDelta")).toContainText("#8 → #1");
  await expect(topRow.locator(".rankDelta .visuallyHidden")).toHaveText(
    "Rank became the top check, rule rank 8 to AI rank 1",
  );

  const pushedRow = rows.filter({ hasText: "F44" }).first();
  await expect(pushedRow.locator(".rankDelta")).toContainText("↓1");
  await expect(pushedRow.locator(".rankDelta")).toContainText("#1 → #2");

  const toggle = page.getByRole("button", { name: "Compare: Rule-based vs AI-ranked" });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.setViewportSize({ width: 320, height: 900 });
  const listOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(listOverflow).toBeLessThanOrEqual(1);
  const aiButtonBox = await page.getByRole("button", { name: "Re-run AI triage" }).boundingBox();
  expect(aiButtonBox?.height ?? 0).toBeGreaterThanOrEqual(44);
  const alertBox = await page.locator("button[data-alert]").first().boundingBox();
  expect(alertBox?.height ?? 0).toBeGreaterThanOrEqual(44);

  await page.setViewportSize({ width: 1280, height: 900 });
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");

  await expect(page.locator(".invarianceHeadline")).toHaveText(
    "0 numbers modified · only priority order & allowed action codes changed",
  );
  const stats = page.locator(".invarianceStats");
  await expect(stats).toContainText("56 metric values compared");
  await expect(stats).toContainText("7 positions changed");
  await expect(stats).toContainText("2 action codes changed");
  await expect(stats).toContainText("in enum action codes");

  const ruleRows = page.locator('.rankColumn[data-source="rule"] .rankRow');
  const aiRows = page.locator('.rankColumn[data-source="ai"] .rankRow');
  await expect(ruleRows).toHaveCount(8);
  await expect(aiRows).toHaveCount(8);
  await expect(ruleRows.first()).toContainText("F44");
  await expect(aiRows.first()).toContainText("H66");
  await expect(aiRows.first()).toContainText("NEW TOP");
  await expect(page.locator('.rankColumn[data-source="ai"] .rankRow[data-changed="true"]')).toHaveCount(2);
  await expect(page.getByText("Action changed", { exact: true })).toHaveCount(2);
  await expect(page.getByText("≡ same numbers", { exact: true })).toHaveCount(8);
  await expect(page.locator('.rankRow[aria-current="true"]')).toHaveCount(2);

  const ruleColumn = await page.locator('.rankColumn[data-source="rule"]').boundingBox();
  const aiColumn = await page.locator('.rankColumn[data-source="ai"]').boundingBox();
  expect(Math.abs((ruleColumn?.y ?? 0) - (aiColumn?.y ?? 0))).toBeLessThan(4);
  expect(aiColumn?.x ?? 0).toBeGreaterThan(
    (ruleColumn?.x ?? 0) + (ruleColumn?.width ?? 0) - 4,
  );

  await page.locator(".panel").screenshot({ path: "docs/screenshots/06-ai-rank-delta.png" });

  await page.setViewportSize({ width: 320, height: 900 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const ruleBox = await page.locator('.rankColumn[data-source="rule"]').boundingBox();
  const aiBox = await page.locator('.rankColumn[data-source="ai"]').boundingBox();
  expect(aiBox?.y ?? 0).toBeGreaterThan((ruleBox?.y ?? 0) + (ruleBox?.height ?? 0) - 4);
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
