import { NextResponse } from "next/server";
import { AiRequestSchema } from "@/lib/ai-contract";
import { requestTriage, type TriageFailureReason } from "@/lib/ai-adapter";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;
const RATE_LIMIT_MAX = 20;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "local";
}

function isRateLimited(key: string, now: number): boolean {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (existing.count >= RATE_LIMIT_MAX) return true;
  existing.count += 1;
  return false;
}

/** Test seam: clears the in-memory window between route tests. */
export function resetRateLimitsForTests(): void {
  buckets.clear();
}

function fallback(reason: string, status = 200) {
  return NextResponse.json({ mode: "rule_based", reason }, { status });
}

export async function POST(request: Request) {
  if (process.env.ENABLE_PUBLIC_AI !== "true") {
    return fallback("AI_DISABLED");
  }

  if (isRateLimited(clientKey(request), Date.now())) {
    return fallback("RATE_LIMITED", 429);
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return fallback("PAYLOAD_TOO_LARGE", 413);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return fallback("INVALID_REQUEST", 400);
  }
  if (raw.length > MAX_BODY_BYTES) {
    return fallback("PAYLOAD_TOO_LARGE", 413);
  }

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fallback("INVALID_REQUEST", 400);
  }

  const parsed = AiRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fallback("INVALID_REQUEST", 400);
  }

  const outcome = await requestTriage(parsed.data.findings);
  if (!outcome.ok) {
    const reason: TriageFailureReason = outcome.reason;
    return fallback(reason);
  }

  return NextResponse.json({
    mode: "ai",
    model: process.env.ANTHROPIC_MODEL ?? "unknown",
    picks: outcome.picks.map((pick) => ({
      finding_id: pick.findingId,
      rank: pick.rank,
      action_code: pick.actionCode,
    })),
  });
}

export async function GET() {
  return NextResponse.json({ error: "Use POST." }, { status: 405 });
}
