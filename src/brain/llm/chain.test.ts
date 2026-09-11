import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chatChain, tryChain, type LlmStep } from "./chain";
import { TimeoutError, withTimeout } from "./timeout";

const STEPS: LlmStep[] = [
  { vendor: "openai", model: "slow" },
  { vendor: "gemini", model: "fast" },
];

describe("withTimeout", () => {
  it("aborts work that exceeds the limit", async () => {
    await expect(
      withTimeout(
        (signal) =>
          new Promise<string>((_, reject) => {
            signal.addEventListener("abort", () => reject(new Error("aborted")));
          }),
        30,
        "slow-model",
      ),
    ).rejects.toBeInstanceOf(TimeoutError);
  });

  it("returns in time when the model answers", async () => {
    await expect(withTimeout(async () => "ok", 200, "fast-model")).resolves.toBe("ok");
  });
});

describe("tryChain", () => {
  it("moves to the next model after a timeout", async () => {
    const result = await tryChain(
      STEPS,
      async (step, signal) => {
        if (step.model === "slow") {
          await new Promise<never>((_, reject) => {
            signal.addEventListener("abort", () => reject(new Error("aborted")));
          });
        }
        return `${step.vendor}:${step.model}`;
      },
      40,
    );
    expect(result.used).toBe("gemini:fast");
    expect(result.value).toBe("gemini:fast");
  });

  it("moves to the next model after an error", async () => {
    const result = await tryChain(
      STEPS,
      async (step) => {
        if (step.model === "slow") throw new Error("429 overloaded");
        return "recovered";
      },
      200,
    );
    expect(result.value).toBe("recovered");
    expect(result.used).toBe("gemini:fast");
  });

  it("skips an empty answer and keeps going", async () => {
    const result = await tryChain(
      STEPS,
      async (step) => (step.model === "slow" ? "" : "hello"),
      200,
      (value) => value.length > 0,
    );
    expect(result.value).toBe("hello");
  });
});

describe("chatChain", () => {
  const keys = [
    "OPENAI_API_KEY",
    "OPENAI_MODEL",
    "OPENAI_FALLBACK_MODELS",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "GEMINI_FALLBACK_MODELS",
  ] as const;
  const prev: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of keys) prev[key] = process.env[key];
  });

  afterEach(() => {
    for (const key of keys) {
      if (prev[key] === undefined) delete process.env[key];
      else process.env[key] = prev[key];
    }
  });

  it("orders Gemini models before OpenAI", () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.OPENAI_MODEL = "gpt-4o-mini";
    process.env.OPENAI_FALLBACK_MODELS = "gpt-4o";
    process.env.GEMINI_API_KEY = "gem-test";
    process.env.GEMINI_MODEL = "gemini-2.0-flash";
    process.env.GEMINI_FALLBACK_MODELS = "gemini-2.5-flash";
    expect(chatChain().map((s) => `${s.vendor}:${s.model}`)).toEqual([
      "gemini:gemini-2.0-flash",
      "gemini:gemini-2.5-flash",
      "openai:gpt-4o-mini",
      "openai:gpt-4o",
    ]);
  });
});
