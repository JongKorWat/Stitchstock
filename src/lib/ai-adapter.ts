import { ACTION_CODES, ACTION_DESCRIPTIONS } from "./actions";
import {
  validateTriageResponse,
  type AiFinding,
  type TriagePick,
} from "./ai-contract";

export const ANTHROPIC_ENDPOINT = "https://api.anthropic.com/v1/messages";
export const ANTHROPIC_VERSION = "2023-06-01";
export const OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";
export const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";
export const TRIAGE_TOOL_NAME = "submit_triage";
export const AI_TIMEOUT_MS = 12_000;
export const AI_MAX_OUTPUT_TOKENS = 512;

export type TriageFailureReason = "AI_NOT_CONFIGURED" | "API_ERROR" | "INVALID_RESPONSE";

export type AiProvider = "anthropic" | "openai";

export type TriageOutcome =
  | { ok: true; picks: TriagePick[]; model: string; provider: AiProvider }
  | { ok: false; reason: TriageFailureReason };

export type ProviderConfig = {
  provider: AiProvider;
  apiKey: string;
  model: string;
};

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

/** The same tool schema, expressed as an OpenAI function tool. */
const OPENAI_TRIAGE_TOOL = {
  type: "function",
  function: {
    name: TRIAGE_TOOL.name,
    description: TRIAGE_TOOL.description,
    parameters: TRIAGE_TOOL.input_schema,
  },
} as const;

type AnthropicContentBlock = {
  type?: string;
  name?: string;
  input?: unknown;
};

type OpenAiToolCall = {
  type?: string;
  function?: { name?: string; arguments?: string };
};

type OpenAiChatBody = {
  choices?: { message?: { content?: string | null; tool_calls?: OpenAiToolCall[] } }[];
};

type RawTriage = { ok: true; input: unknown } | { ok: false; reason: TriageFailureReason };

/**
 * Picks the provider from the environment. Anthropic wins only when both its
 * key and model are present; otherwise an OpenAI key selects the OpenAI path
 * with `gpt-4o-mini` as the default model.
 */
export function resolveProvider(env: NodeJS.ProcessEnv = process.env): ProviderConfig | null {
  const anthropicKey = env.ANTHROPIC_API_KEY;
  const anthropicModel = env.ANTHROPIC_MODEL;
  if (anthropicKey && anthropicModel) {
    return { provider: "anthropic", apiKey: anthropicKey, model: anthropicModel };
  }

  const openaiKey = env.OPENAI_API_KEY;
  if (openaiKey) {
    return { provider: "openai", apiKey: openaiKey, model: env.OPENAI_MODEL || OPENAI_DEFAULT_MODEL };
  }

  return null;
}

async function callAnthropic(
  config: ProviderConfig,
  findings: AiFinding[],
  signal: AbortSignal,
): Promise<RawTriage> {
  const response = await fetch(ANTHROPIC_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": config.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: config.model,
      max_tokens: AI_MAX_OUTPUT_TOKENS,
      temperature: 0,
      system: SYSTEM_PROMPT,
      tools: [TRIAGE_TOOL],
      tool_choice: { type: "tool", name: TRIAGE_TOOL_NAME },
      messages: [{ role: "user", content: JSON.stringify({ findings }) }],
    }),
    signal,
  });

  if (!response.ok) return { ok: false, reason: "API_ERROR" };

  const body = (await response.json()) as { content?: AnthropicContentBlock[] };
  const toolUse = body.content?.find(
    (block) => block.type === "tool_use" && block.name === TRIAGE_TOOL_NAME,
  );
  if (!toolUse || toolUse.input === undefined) {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }

  return { ok: true, input: toolUse.input };
}

async function callOpenAi(
  config: ProviderConfig,
  findings: AiFinding[],
  signal: AbortSignal,
): Promise<RawTriage> {
  const response = await fetch(OPENAI_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0,
      max_completion_tokens: AI_MAX_OUTPUT_TOKENS,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify({ findings }) },
      ],
      tools: [OPENAI_TRIAGE_TOOL],
      tool_choice: { type: "function", function: { name: TRIAGE_TOOL_NAME } },
    }),
    signal,
  });

  if (!response.ok) return { ok: false, reason: "API_ERROR" };

  const body = (await response.json()) as OpenAiChatBody;
  const toolCall = body.choices?.[0]?.message?.tool_calls?.find(
    (call) => call.function?.name === TRIAGE_TOOL_NAME && call.function.arguments !== undefined,
  );
  const rawArguments = toolCall?.function?.arguments;
  if (typeof rawArguments !== "string") {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }

  try {
    return { ok: true, input: JSON.parse(rawArguments) };
  } catch {
    return { ok: false, reason: "INVALID_RESPONSE" };
  }
}

/**
 * Real adapter. Called only by the server route. Missing configuration is a
 * typed failure, never an exception that reaches the UI.
 */
export async function requestTriage(findings: AiFinding[]): Promise<TriageOutcome> {
  const config = resolveProvider();
  if (!config) return { ok: false, reason: "AI_NOT_CONFIGURED" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const raw =
      config.provider === "anthropic"
        ? await callAnthropic(config, findings, controller.signal)
        : await callOpenAi(config, findings, controller.signal);
    if (!raw.ok) return { ok: false, reason: raw.reason };

    const validated = validateTriageResponse(
      raw.input,
      findings.map((finding) => finding.finding_id),
    );
    if (!validated.ok) return { ok: false, reason: "INVALID_RESPONSE" };

    return { ok: true, picks: validated.picks, model: config.model, provider: config.provider };
  } catch {
    return { ok: false, reason: "API_ERROR" };
  } finally {
    clearTimeout(timer);
  }
}
