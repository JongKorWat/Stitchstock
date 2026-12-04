import { describe, expect, it } from "vitest";
import {
  OPENAI_DEFAULT_MODEL,
  OPENAI_ENDPOINT,
  resolveProvider,
  TRIAGE_TOOL_NAME,
} from "@/lib/ai-adapter";

function env(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv;
}

describe("resolveProvider", () => {
  it("returns null when no provider is configured", () => {
    expect(resolveProvider(env({}))).toBeNull();
  });

  it("selects Anthropic when both its key and model are present", () => {
    expect(
      resolveProvider(env({ ANTHROPIC_API_KEY: "a-key", ANTHROPIC_MODEL: "claude-test" })),
    ).toEqual({ provider: "anthropic", apiKey: "a-key", model: "claude-test" });
  });

  it("does not select Anthropic when only the key is present", () => {
    expect(resolveProvider(env({ ANTHROPIC_API_KEY: "a-key" }))).toBeNull();
  });

  it("does not select Anthropic when only the model is present", () => {
    expect(resolveProvider(env({ ANTHROPIC_MODEL: "claude-test" }))).toBeNull();
  });

  it("selects OpenAI with the default model when OPENAI_MODEL is unset", () => {
    expect(resolveProvider(env({ OPENAI_API_KEY: "o-key" }))).toEqual({
      provider: "openai",
      apiKey: "o-key",
      model: OPENAI_DEFAULT_MODEL,
    });
    expect(OPENAI_DEFAULT_MODEL).toBe("gpt-4o-mini");
  });

  it("treats an empty OPENAI_MODEL as unset", () => {
    expect(resolveProvider(env({ OPENAI_API_KEY: "o-key", OPENAI_MODEL: "" }))?.model).toBe(
      OPENAI_DEFAULT_MODEL,
    );
  });

  it("uses OPENAI_MODEL when it is set", () => {
    expect(
      resolveProvider(env({ OPENAI_API_KEY: "o-key", OPENAI_MODEL: "gpt-5-mini" }))?.model,
    ).toBe("gpt-5-mini");
  });

  it("falls back to OpenAI when Anthropic is only half configured", () => {
    expect(
      resolveProvider(env({ ANTHROPIC_API_KEY: "a-key", OPENAI_API_KEY: "o-key" })),
    ).toEqual({ provider: "openai", apiKey: "o-key", model: OPENAI_DEFAULT_MODEL });
  });

  it("keeps a single shared tool name and endpoint for both providers", () => {
    expect(TRIAGE_TOOL_NAME).toBe("submit_triage");
    expect(OPENAI_ENDPOINT).toBe("https://api.openai.com/v1/chat/completions");
  });
});
