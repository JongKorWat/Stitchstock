import { ACTION_CODES, ACTION_DESCRIPTIONS } from "./actions";
import {
  validateTriageResponse,
  type AiFinding,
  type TriagePick,
} from "./ai-contract";

export const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2023-06-01";
export const TRIAGE_TOOL_NAME = "submit_triage";
export const AI_TIMEOUT_MS = 12_000;
export const AI_MAX_OUTPUT_TOKENS = 512;

export type TriageFailureReason = "AI_NOT_CONFIGURED" | "API_ERROR" | "INVALID_RESPONSE";

export type TriageOutcome =
  | { ok: true; picks: TriagePick[] }
  | { ok: false; reason: TriageFailureReason };

const SYSTEM_PROMPT = `You triage inventory alerts for a small shop's weekly CSV comparison.

You receive computed facts only. Never calculate, estimate, or restate a number; the application already owns every metric and will render the sentences itself.

Choose at most three findings that a person should check first, and assign each one action code from the allowed list:
${ACTION_CODES.map((code) => `- ${code}: ${ACTION_DESCRIPTIONS[code]}`).join("\n")}

Rules:
- Use only finding_id values present in the input.
- Rank 1 is the most urgent; ranks must be unique.
- Prefer a stockout risk with very low coverage over a large sales swing when both are plausible.
- Return no more than three picks. Returning fewer is allowed.
- Answer ONLY by calling ${TRIAGE_TOOL_NAME}.`;

const TRIAGE_TOOL = {
  name: TRIAGE_TOOL_NAME,
  description: "Return the ranked checks and the allowed action code for each.",
  input_schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      picks: {
        type: "array",
        maxItems: 3,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            finding_id: { type: "string", description: "A finding_id copied from the input." },
            rank: { type: "integer", minimum: 1, maximum: 3 },
            action_code: { type: "string", enum: [...ACTION_CODES] },
          },
          required: ["finding_id", "rank", "action_code"],
        },
      },
    },
    required: ["picks"],
  },
} as const;

type AnthropicContentBlock = {
  type?: string;
  name?: string;
  input?: unknown;
};

/**
 * Real Anthropic adapter. Called only by the server route. Missing
 * configuration is a typed failure, never an exception that reaches the UI.
 */
export async function requestTriage(findings: AiFinding[]): Promise<TriageOutcome> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL;
  if (!apiKey || !model) return { ok: false, reason: "AI_NOT_CONFIGURED" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(ANTHROPIC_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: AI_MAX_OUTPUT_TOKENS,
        temperature: 0,
        system: SYSTEM_PROMPT,
        tools: [TRIAGE_TOOL],
        tool_choice: { type: "tool", name: TRIAGE_TOOL_NAME },
        messages: [{ role: "user", content: JSON.stringify({ findings }) }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) return { ok: false, reason: "API_ERROR" };

    const body = (await response.json()) as { content?: AnthropicContentBlock[] };
    const toolUse = body.content?.find(
      (block) => block.type === "tool_use" && block.name === TRIAGE_TOOL_NAME,
    );
    if (!toolUse || toolUse.input === undefined) {
      return { ok: false, reason: "INVALID_RESPONSE" };
    }

    const validated = validateTriageResponse(
      toolUse.input,
      findings.map((finding) => finding.finding_id),
    );
    if (!validated.ok) return { ok: false, reason: "INVALID_RESPONSE" };
    return { ok: true, picks: validated.picks };
  } catch {
    return { ok: false, reason: "API_ERROR" };
  } finally {
    clearTimeout(timer);
  }
}
