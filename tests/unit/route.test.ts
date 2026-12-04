import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST, resetRateLimitsForTests } from "@/app/api/prioritize/route";
import { toAiPayload } from "@/lib/ai-contract";
import { demoComparison } from "./helpers";

const payload = toAiPayload(demoComparison().findings);
const firstId = payload.findings[0]?.finding_id as string;
const secondId = payload.findings[1]?.finding_id as string;

const ENV_KEYS = [
  "ENABLE_PUBLIC_AI",
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "OPENAI_API_KEY",
  "OPENAI_MODEL",
] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

function request(body: unknown = payload, ip = "198.51.100.7"): Request {
  return new Request("http://localhost/api/prioritize", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

function anthropicResponse(input: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      content: [{ type: "tool_use", name: "submit_triage", input }],
    }),
    { status, headers: { "content-type": "application/json" } },
  );
}

function openAiResponse(input: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      choices: [
        {
          message: {
            role: "assistant",
            tool_calls: [
              {
                id: "call_test",
                type: "function",
                function: { name: "submit_triage", arguments: JSON.stringify(input) },
              },
            ],
          },
        },
      ],
    }),
    { status, headers: { "content-type": "application/json" } },
  );
}

function openAiTransport(input: unknown, status = 200) {
  return vi.fn(async () => openAiResponse(input, status));
}

function openAiBody(fetchMock: { mock: { calls: unknown[][] } }): Record<string, unknown> {
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(url).toBe("https://api.openai.com/v1/chat/completions");
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  resetRateLimitsForTests();
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.unstubAllGlobals();
  resetRateLimitsForTests();
});

describe("POST /api/prioritize", () => {
  it("falls back without calling the provider when public AI is off", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "AI_DISABLED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports missing configuration when enabled without a key", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "AI_NOT_CONFIGURED" });
  });

  it("returns validated picks from the mocked model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";

    const fetchMock = vi.fn(async () =>
      anthropicResponse({
        picks: [
          { finding_id: secondId, rank: 2, action_code: "promote_overstock" },
          { finding_id: firstId, rank: 1, action_code: "reorder_urgent" },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.mode).toBe("ai");
    expect(body.model).toBe("claude-test");
    expect(body.picks).toEqual([
      { finding_id: firstId, rank: 1, action_code: "reorder_urgent" },
      { finding_id: secondId, rank: 2, action_code: "promote_overstock" },
    ]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const sent = JSON.parse(String(init.body));
    expect(sent.model).toBe("claude-test");
    expect(sent.tool_choice).toEqual({ type: "tool", name: "submit_triage" });
    expect(sent.messages[0].content).not.toContain("A17");
  });

  it("falls back when the provider returns an error", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "API_ERROR" });
  });

  it("falls back when the provider throws", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "API_ERROR" });
  });

  it("rejects a disallowed action code from the model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        anthropicResponse({
          picks: [{ finding_id: firstId, rank: 1, action_code: "drop_everything" }],
        }),
      ),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("rejects a finding id that was not submitted", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        anthropicResponse({
          picks: [{ finding_id: "f_deadbeef", rank: 1, action_code: "reorder_urgent" }],
        }),
      ),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("returns validated picks from the mocked OpenAI model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";

    const fetchMock = openAiTransport({
      picks: [
        { finding_id: secondId, rank: 2, action_code: "promote_overstock" },
        { finding_id: firstId, rank: 1, action_code: "reorder_urgent" },
      ],
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(request());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.mode).toBe("ai");
    expect(body.model).toBe("gpt-4o-mini");
    expect(body.picks).toEqual([
      { finding_id: firstId, rank: 1, action_code: "reorder_urgent" },
      { finding_id: secondId, rank: 2, action_code: "promote_overstock" },
    ]);

    const sent = openAiBody(fetchMock);
    expect(sent.model).toBe("gpt-4o-mini");
    expect(sent.temperature).toBe(0);
    expect(sent.max_completion_tokens).toBe(512);
    expect(sent.tool_choice).toEqual({ type: "function", function: { name: "submit_triage" } });
    const [tool] = sent.tools as { type: string; function: { name: string; parameters: unknown } }[];
    expect(tool?.type).toBe("function");
    expect(tool?.function.name).toBe("submit_triage");
    expect(tool?.function.parameters).toMatchObject({
      type: "object",
      properties: { picks: { type: "array", maxItems: 3 } },
      required: ["picks"],
    });
    const [systemMessage, userMessage] = sent.messages as { role: string; content: string }[];
    expect(systemMessage?.role).toBe("system");
    expect(userMessage?.role).toBe("user");
    expect(userMessage?.content).not.toContain("A17");
    expect(userMessage?.content).not.toContain("last-week.csv");
  });

  it("honours OPENAI_MODEL when it is set", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    process.env.OPENAI_MODEL = "gpt-5-mini";

    const fetchMock = openAiTransport({
      picks: [{ finding_id: firstId, rank: 1, action_code: "reorder_urgent" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const body = await (await POST(request())).json();
    expect(body.mode).toBe("ai");
    expect(body.model).toBe("gpt-5-mini");
    expect(openAiBody(fetchMock).model).toBe("gpt-5-mini");
  });

  it("prefers Anthropic when both providers are configured", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.ANTHROPIC_MODEL = "claude-test";
    process.env.OPENAI_API_KEY = "test-openai-key";

    const fetchMock = vi.fn(async () =>
      anthropicResponse({ picks: [{ finding_id: firstId, rank: 1, action_code: "reorder_urgent" }] }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const body = await (await POST(request())).json();
    expect(body.model).toBe("claude-test");
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
  });

  it("uses OpenAI when the Anthropic key exists without a model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.OPENAI_API_KEY = "test-openai-key";

    const fetchMock = openAiTransport({
      picks: [{ finding_id: firstId, rank: 1, action_code: "reorder_urgent" }],
    });
    vi.stubGlobal("fetch", fetchMock);

    const body = await (await POST(request())).json();
    expect(body.mode).toBe("ai");
    expect(body.model).toBe("gpt-4o-mini");
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
  });

  it("falls back when the OpenAI provider returns an error", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 429 })));

    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "API_ERROR" });
  });

  it("falls back when the OpenAI request throws", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network down");
    }));

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "API_ERROR" });
  });

  it("rejects unparsable OpenAI tool arguments", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  tool_calls: [{ type: "function", function: { name: "submit_triage", arguments: "{not json" } }],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("rejects an OpenAI response without a submit_triage tool call", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({ choices: [{ message: { content: "Here are my picks: ..." } }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      ),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("rejects a disallowed action code from the OpenAI model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal(
      "fetch",
      openAiTransport({ picks: [{ finding_id: firstId, rank: 1, action_code: "drop_everything" }] }),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("rejects a finding id outside the payload from the OpenAI model", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";
    process.env.OPENAI_API_KEY = "test-openai-key";
    vi.stubGlobal(
      "fetch",
      openAiTransport({ picks: [{ finding_id: "f_deadbeef", rank: 1, action_code: "reorder_urgent" }] }),
    );

    const response = await POST(request());
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_RESPONSE" });
  });

  it("rejects an invalid request body", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";

    const response = await POST(request({ findings: [] }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "INVALID_REQUEST" });
  });

  it("rejects an oversized body", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";

    const response = await POST(request({ ...payload, pad: "x".repeat(20_000) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({ mode: "rule_based", reason: "PAYLOAD_TOO_LARGE" });
  });

  it("rate limits a client after twenty requests", async () => {
    process.env.ENABLE_PUBLIC_AI = "true";

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const response = await POST(request(payload, "203.0.113.9"));
      expect(response.status).toBe(200);
    }

    const blocked = await POST(request(payload, "203.0.113.9"));
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({ mode: "rule_based", reason: "RATE_LIMITED" });
  });
});
