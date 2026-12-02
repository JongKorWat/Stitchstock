"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toAiPayload, validateTriageResponse, type TriagePick } from "@/lib/ai-contract";
import { buildComparison } from "@/lib/analysis";
import { parseCsvFile, type CsvIssue } from "@/lib/csv";
import {
  DEMO_LAST_WEEK_CSV,
  DEMO_LAST_WEEK_FILE,
  DEMO_THIS_WEEK_CSV,
  DEMO_THIS_WEEK_FILE,
} from "@/lib/demo";
import { snapshotMetrics, verifyInvariance, type MetricSnapshot } from "@/lib/rank-delta";
import type { ComparisonResult } from "@/lib/types";
import { AllSkusTable } from "./AllSkusTable";
import { Brand } from "./Brand";
import { EvidencePanel } from "./EvidencePanel";
import { ArrowIcon, FileIcon, LockIcon, SparkIcon } from "./Icons";
import { PayloadPreview } from "./PayloadPreview";
import { PriorityList } from "./PriorityList";
import { RankCompare } from "./RankCompare";
import { SummaryCards } from "./SummaryCards";

type AiState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ai"; picks: TriagePick[]; model: string | null }
  | { status: "rule"; reason: string };

type ApiResponse =
  | { mode: "ai"; model?: string; picks: { finding_id: string; rank: number; action_code: string }[] }
  | { mode: "rule_based"; reason: string };

const REASON_TEXT: Record<string, string> = {
  AI_DISABLED: "AI is off in this build",
  AI_NOT_CONFIGURED: "No API key configured",
  API_ERROR: "The provider did not answer",
  INVALID_RESPONSE: "The model returned an unusable answer",
  RATE_LIMITED: "Too many requests, try later",
  PAYLOAD_TOO_LARGE: "The payload was too large",
  INVALID_REQUEST: "The request was rejected",
  NETWORK: "The request failed",
};

export function StitchStockApp() {
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [thisFile, setThisFile] = useState<File | null>(null);
  const [fileEpoch, setFileEpoch] = useState(0);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [issues, setIssues] = useState<CsvIssue[] | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiState, setAiState] = useState<AiState>({ status: "idle" });
  const [previewOpen, setPreviewOpen] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [priorityView, setPriorityView] = useState<"list" | "compare">("list");
  const [metricSnapshot, setMetricSnapshot] = useState<MetricSnapshot[] | null>(null);

  const intakeRef = useRef<HTMLElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const resultsRef = useRef<HTMLElement | null>(null);

  const loadComparison = useCallback(
    (lastText: string, lastName: string, thisText: string, thisName: string) => {
      const parsedLast = parseCsvFile(lastText, lastName);
      const parsedThis = parseCsvFile(thisText, thisName);
      setPriorityView("list");
      setMetricSnapshot(null);

      if (!parsedLast.ok || !parsedThis.ok) {
        setIssues([
          ...(parsedLast.ok ? [] : parsedLast.issues),
          ...(parsedThis.ok ? [] : parsedThis.issues),
        ]);
        setResult(null);
        setSelectedId(null);
        setAiState({ status: "idle" });
        return;
      }

      const comparison = buildComparison(parsedLast.dataset, parsedThis.dataset);
      setIssues(null);
      setFatalError(null);
      setResult(comparison);
      setSelectedId(comparison.findings[0]?.findingId ?? null);
      setAiState({ status: "idle" });
    },
    [],
  );

  const loadDemo = useCallback(() => {
    setLastFile(null);
    setThisFile(null);
    setFileEpoch((value) => value + 1);
    loadComparison(
      DEMO_LAST_WEEK_CSV,
      DEMO_LAST_WEEK_FILE,
      DEMO_THIS_WEEK_CSV,
      DEMO_THIS_WEEK_FILE,
    );
  }, [loadComparison]);

  const compareSelected = useCallback(async () => {
    if (!lastFile || !thisFile) return;
    setComparing(true);
    setFatalError(null);
    try {
      const [lastText, thisText] = await Promise.all([lastFile.text(), thisFile.text()]);
      loadComparison(lastText, lastFile.name, thisText, thisFile.name);
    } catch {
      setFatalError("One of the files could not be read. Select it again and retry.");
    } finally {
      setComparing(false);
    }
  }, [lastFile, thisFile, loadComparison]);

  const startOver = useCallback(() => {
    setResult(null);
    setIssues(null);
    setSelectedId(null);
    setAiState({ status: "idle" });
    setPriorityView("list");
    setMetricSnapshot(null);
    setLastFile(null);
    setThisFile(null);
    setFatalError(null);
    setFileEpoch((value) => value + 1);
    requestAnimationFrame(() => {
      intakeRef.current?.scrollIntoView({ block: "center" });
      firstInputRef.current?.focus();
    });
  }, []);

  const focusIntake = useCallback(() => {
    intakeRef.current?.scrollIntoView({ block: "center" });
    firstInputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (result) resultsRef.current?.scrollIntoView({ block: "start" });
  }, [result]);

  const payload = useMemo(() => (result ? toAiPayload(result.findings) : null), [result]);
  const aiPicks = useMemo(() => (aiState.status === "ai" ? aiState.picks : []), [aiState]);
  const invariance = useMemo(
    () =>
      result ? verifyInvariance(result.findings, aiPicks, metricSnapshot ?? undefined) : null,
    [result, aiPicks, metricSnapshot],
  );
  const selectedFinding =
    result && selectedId
      ? (result.findings.find((finding) => finding.findingId === selectedId) ?? null)
      : null;

  const confirmSend = useCallback(async () => {
    if (!result || !payload) return;
    const allowedIds = result.findings.map((finding) => finding.findingId);
    setPreviewOpen(false);
    setMetricSnapshot(snapshotMetrics(result.findings));
    setAiState({ status: "loading" });

    try {
      const response = await fetch("/api/prioritize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await response.json()) as ApiResponse;

      if (data.mode === "ai") {
        const validated = validateTriageResponse({ picks: data.picks }, allowedIds);
        if (validated.ok && validated.picks.length > 0) {
          setAiState({ status: "ai", picks: validated.picks, model: data.model ?? null });
          return;
        }
        setAiState({ status: "rule", reason: "INVALID_RESPONSE" });
        return;
      }

      setAiState({ status: "rule", reason: data.reason || "API_ERROR" });
    } catch {
      setAiState({ status: "rule", reason: "NETWORK" });
    }
  }, [result, payload]);

  const modeLabel = aiState.status === "ai" ? "AI triage" : "Rule-based";
  const modeBadgeClass = aiState.status === "ai" ? "badge badgeAi" : "badge badgeRule";

  let aiBarText: string;
  if (aiState.status === "loading") {
    aiBarText = "Sending the aggregated alerts for ranking…";
  } else if (aiState.status === "ai") {
    aiBarText = `AI triage ranked ${aiState.picks.length} checks; ${invariance?.numbersModified ?? 0} numbers modified — only the order and action labels changed.`;
  } else if (aiState.status === "rule") {
    aiBarText = `${REASON_TEXT[aiState.reason] ?? "AI was not used"}. All comparison features keep working.`;
  } else {
    aiBarText =
      "Recommendations are rule-based. AI can re-rank the top checks; only the aggregated numbers in the preview leave this tab.";
  }

  return (
    <div className="page">
      <header className="siteHeader">
        <Brand />
        <div className="headerMeta">
          <span className="privacyChip">
            <LockIcon />
            CSVs stay in this tab
          </span>
          <span className="badge badgeSource">Kiroween 2026 · Frankenstein</span>
        </div>
      </header>

      <main id="main">
        {!result && !issues ? (
          <>
            <section className="hero" aria-labelledby="hero-title">
              <div>
                <p className="eyebrow">Week-over-week stock triage</p>
                <h1 className="heroTitle" id="hero-title">
                  Stitch last week
                  <br />
                  to <em>this week.</em>
                </h1>
                <p className="heroLede">
                  Two CSV exports. One minute. A ranked list of the stockout risks and sales swings
                  to check first, with the exact rows behind every call.
                </p>
                <div className="heroActions">
                  <button type="button" className="btn btnPrimary" onClick={loadDemo}>
                    Load demo
                  </button>
                  <button type="button" className="btn btnGhost" onClick={focusIntake}>
                    Compare my CSVs
                    <ArrowIcon />
                  </button>
                </div>
              </div>

              <aside className="heroAside" aria-label="What the demo surfaces">
                <p className="heroAsideTitle">What a demo run surfaces</p>
                <ul className="miniRows">
                  <li className="miniRow">
                    <span className="miniSku">A17</span>
                    <span className="miniValue up">+100% · 1.5 days</span>
                  </li>
                  <li className="miniRow">
                    <span className="miniSku">E33</span>
                    <span className="miniValue up">1.4 days left</span>
                  </li>
                  <li className="miniRow">
                    <span className="miniSku">H66</span>
                    <span className="miniValue calm">−62.5% · 93.3 days</span>
                  </li>
                </ul>
                <p className="heroAsideFoot">
                  Synthetic data only. A17 is the case the walkthrough checks: 14 → 28 units, 6 on
                  hand, 1.5 days of cover.
                </p>
              </aside>
            </section>

            <Intake
              ref={intakeRef}
              firstInputRef={firstInputRef}
              fileEpoch={fileEpoch}
              lastFile={lastFile}
              thisFile={thisFile}
              comparing={comparing}
              onLastFile={setLastFile}
              onThisFile={setThisFile}
              onCompare={compareSelected}
              onDemo={loadDemo}
            />

            <ol className="steps">
              <li className="step">
                <span className="stepNum">01</span>
                <h2 className="stepTitle">Drop in two weeks</h2>
                <p className="stepText">
                  Headers <code>sku, name, units_sold, on_hand</code>. BOM, quoted commas, and
                  Windows line endings are handled.
                </p>
              </li>
              <li className="step">
                <span className="stepNum">02</span>
                <h2 className="stepTitle">Read the short list</h2>
                <p className="stepText">
                  Stockout risk under three days of cover, and swings of at least five units and
                  thirty percent, ranked by severity.
                </p>
              </li>
              <li className="step">
                <span className="stepNum">03</span>
                <h2 className="stepTitle">Check the receipt</h2>
                <p className="stepText">
                  Every alert opens the formula, the threshold, and the raw row numbers in both
                  files.
                </p>
              </li>
            </ol>
          </>
        ) : null}

        {fatalError ? (
          <div className="errorPanel" role="alert">
            <h2 className="errorTitle">The files were not compared</h2>
            <p className="errorLede">{fatalError}</p>
            <div className="errorActions">
              <button type="button" className="btn btnPrimary btnSmall" onClick={startOver}>
                Try again
              </button>
            </div>
          </div>
        ) : null}

        {issues ? (
          <>
            <section className="errorPanel" role="alert" aria-labelledby="error-title">
              <h2 className="errorTitle" id="error-title">
                Nothing was compared
              </h2>
              <p className="errorLede">
                The comparison stopped so the file can be fixed. Row numbers include the header
                row, so the first data row is row 2.
              </p>
              <ul className="errorList">
                {issues.map((issue, index) => (
                  <li
                    className="errorItem"
                    key={`${issue.fileName}-${issue.row}-${issue.code}-${index}`}
                  >
                    <div>
                      <span className="errorFile">{issue.fileName}</span>
                      {" · "}
                      <span className="errorRow">row {issue.row}</span>
                      {issue.column ? ` · ${issue.column}` : ""}
                    </div>
                    <div className="errorMessage">{issue.message}</div>
                    {issue.value ? <div className="errorValue">value: {issue.value}</div> : null}
                  </li>
                ))}
              </ul>
              <div className="errorActions">
                <button type="button" className="btn btnPrimary btnSmall" onClick={startOver}>
                  Try again
                </button>
                <button type="button" className="btn btnGhost btnSmall" onClick={loadDemo}>
                  Load demo instead
                </button>
              </div>
            </section>

            <Intake
              ref={intakeRef}
              firstInputRef={firstInputRef}
              fileEpoch={fileEpoch}
              lastFile={lastFile}
              thisFile={thisFile}
              comparing={comparing}
              onLastFile={setLastFile}
              onThisFile={setThisFile}
              onCompare={compareSelected}
              onDemo={loadDemo}
            />
          </>
        ) : null}

        {result ? (
          <section className="results" ref={resultsRef} aria-label="Comparison results">
            <div className="resultsHeader">
              <div>
                <h1 className="resultsTitle">What to check first</h1>
                <p className="resultsSub">
                  {result.lastFileName} → {result.thisFileName}
                </p>
              </div>
              <div className="resultsActions">
                <button type="button" className="btn btnGhost btnSmall" onClick={startOver}>
                  Compare another pair
                </button>
              </div>
            </div>

            <SummaryCards summary={result.summary} />

            <div className="panel">
              <div className="panelHeader">
                <div>
                  <h2 className="panelTitle">Priority check list</h2>
                  <p className="panelSub">
                    {result.findings.length} alerts across {result.summary.totalSkus} SKUs, ranked by
                    severity
                  </p>
                </div>
                <div className="panelHeaderSide">
                  <span className={modeBadgeClass} aria-live="polite">
                    {modeLabel}
                  </span>
                  {aiPicks.length > 0 ? (
                    <div className="viewToggle" role="group" aria-label="Priority view">
                      <button
                        type="button"
                        className="viewToggleBtn"
                        aria-pressed={priorityView === "list"}
                        onClick={() => setPriorityView("list")}
                      >
                        Priority list
                      </button>
                      <button
                        type="button"
                        className="viewToggleBtn"
                        aria-pressed={priorityView === "compare"}
                        onClick={() => setPriorityView("compare")}
                      >
                        Compare: Rule-based vs AI-ranked
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="aiBar">
                <p className="aiBarText">{aiBarText}</p>
                <div className="aiBarActions">
                  <button
                    type="button"
                    className="btn btnGhost btnSmall"
                    onClick={() => setPreviewOpen(true)}
                    disabled={result.findings.length === 0 || aiState.status === "loading"}
                  >
                    <SparkIcon />
                    {aiState.status === "ai" ? "Re-run AI triage" : "AI triage"}
                  </button>
                </div>
              </div>

              {priorityView === "compare" && aiPicks.length > 0 ? (
                <RankCompare
                  findings={result.findings}
                  aiPicks={aiPicks}
                  snapshot={metricSnapshot ?? undefined}
                  selectedId={selectedId}
                />
              ) : (
                <PriorityList
                  findings={result.findings}
                  aiPicks={aiPicks}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                />
              )}
            </div>

            {selectedFinding ? (
              <EvidencePanel
                finding={selectedFinding}
                comparison={result}
                aiPicks={aiPicks}
              />
            ) : null}

            <AllSkusTable items={result.items} />
          </section>
        ) : null}
      </main>

      <footer className="siteFooter">
        <p className="footerNote">
          Built for Kiroween 2026, Frankenstein category. Synthetic data. No accounts, no cookies,
          no storage — the raw CSVs never leave this browser tab.
        </p>
        <span>StitchStock · MIT</span>
      </footer>

      <PayloadPreview
        open={previewOpen}
        payload={payload}
        onCancel={() => setPreviewOpen(false)}
        onConfirm={confirmSend}
        busy={aiState.status === "loading"}
      />
    </div>
  );
}

type IntakeProps = {
  ref: React.RefObject<HTMLElement | null>;
  firstInputRef: React.RefObject<HTMLInputElement | null>;
  fileEpoch: number;
  lastFile: File | null;
  thisFile: File | null;
  comparing: boolean;
  onLastFile: (file: File | null) => void;
  onThisFile: (file: File | null) => void;
  onCompare: () => void;
  onDemo: () => void;
};

function Intake({
  ref,
  firstInputRef,
  fileEpoch,
  lastFile,
  thisFile,
  comparing,
  onLastFile,
  onThisFile,
  onCompare,
  onDemo,
}: IntakeProps) {
  return (
    <section className="intake" id="compare" ref={ref} aria-labelledby="intake-title">
      <div className="intakeHead">
        <h2 className="intakeTitle" id="intake-title">
          Compare two weeks
        </h2>
        <p className="intakeHint">
          Headers: sku, name, units_sold, on_hand · up to 5,000 rows per file
        </p>
      </div>

      <div className="intakeGrid">
        <div className="fileField">
          <label className="filePick" data-loaded={lastFile !== null} htmlFor="last-week-file">
            <span className="fileIcon" aria-hidden="true">
              <FileIcon />
            </span>
            <span>
              <span className="filePickLabel">Last week</span>
              <span className="filePickName">{lastFile?.name ?? "Choose a CSV"}</span>
              <span className="filePickHint">The 7 days before this week</span>
            </span>
            <input
              className="visuallyHidden"
              id="last-week-file"
              key={`last-${fileEpoch}`}
              ref={firstInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => onLastFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>

        <div className="fileField">
          <label className="filePick" data-loaded={thisFile !== null} htmlFor="this-week-file">
            <span className="fileIcon" aria-hidden="true">
              <FileIcon />
            </span>
            <span>
              <span className="filePickLabel">This week</span>
              <span className="filePickName">{thisFile?.name ?? "Choose a CSV"}</span>
              <span className="filePickHint">The latest 7 days</span>
            </span>
            <input
              className="visuallyHidden"
              id="this-week-file"
              key={`this-${fileEpoch}`}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => onThisFile(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      </div>

      <div className="intakeFooter">
        <p className="hint">
          <strong>Nothing is uploaded.</strong> Both files are parsed in this tab and kept in
          memory. Only the aggregated alert payload you review can be sent, and only after you
          confirm it.
        </p>
        <div className="intakeActions">
          <button type="button" className="btn btnPrimary" onClick={onCompare} disabled={!lastFile || !thisFile || comparing}>
            {comparing ? "Comparing…" : "Compare my CSVs"}
          </button>
          <button type="button" className="btnLink" onClick={onDemo}>
            or load the demo data
          </button>
        </div>
      </div>
    </section>
  );
}
