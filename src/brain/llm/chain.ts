import type { JarvisDraft } from "./jarvis-prompt";
import { geminiProvider } from "./gemini";
import { openaiProvider } from "./openai";
import type { LlmProvider } from "./provider";
import { readTimeoutMs, withTimeout } from "./timeout";
import type { Mode, PerceiveAudioResult, PerceiveImageResult, Situation } from "../types";

export type LlmVendor = "openai" | "gemini";

export interface LlmStep {
  vendor: LlmVendor;
  model: string;
}

export interface ChainResult<T> {
  value: T;
  used: string;
}

function csv(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function pushUnique(steps: LlmStep[], vendor: LlmVendor, model: string) {
  if (!model) return;
  if (steps.some((s) => s.vendor === vendor && s.model === model)) return;
  steps.push({ vendor, model });
}

function pushGemini(steps: LlmStep[]) {
  if (!process.env.GEMINI_API_KEY) return;
  pushUnique(steps, "gemini", process.env.GEMINI_MODEL || "gemini-2.0-flash");
  for (const model of csv(process.env.GEMINI_FALLBACK_MODELS)) {
    pushUnique(steps, "gemini", model);
  }
}

function pushOpenAIChat(steps: LlmStep[]) {
  if (!process.env.OPENAI_API_KEY) return;
  pushUnique(steps, "openai", process.env.OPENAI_MODEL || "gpt-4o-mini");
  for (const model of csv(process.env.OPENAI_FALLBACK_MODELS)) {
    pushUnique(steps, "openai", model);
  }
}

function pushOpenAITranscribe(steps: LlmStep[]) {
  if (!process.env.OPENAI_API_KEY) return;
  pushUnique(steps, "openai", process.env.OPENAI_TRANSCRIBE_MODEL || "whisper-1");
  for (const model of csv(process.env.OPENAI_TRANSCRIBE_FALLBACK_MODELS)) {
    pushUnique(steps, "openai", model);
  }
}

export function chatChain(): LlmStep[] {
  const steps: LlmStep[] = [];
  pushGemini(steps);
  pushOpenAIChat(steps);
  return steps;
}

export function transcribeChain(prefer: "gemini" | "openai" = "gemini"): LlmStep[] {
  const steps: LlmStep[] = [];
  if (prefer === "openai") {
    pushOpenAITranscribe(steps);
    pushGemini(steps);
  } else {
    pushGemini(steps);
    pushOpenAITranscribe(steps);
  }
  return steps;
}

export function visionChain(): LlmStep[] {
  return chatChain();
}

export function chatTimeoutMs(): number {
  return readTimeoutMs("LLM_TIMEOUT_MS", 8000);
}

export function sttTimeoutMs(): number {
  return readTimeoutMs("LLM_TIMEOUT_STT_MS", 20000);
}

export function visionTimeoutMs(): number {
  return readTimeoutMs("LLM_TIMEOUT_VISION_MS", 12000);
}

export function stepId(step: LlmStep): string {
  return `${step.vendor}:${step.model}`;
}

export async function tryChain<T>(
  steps: LlmStep[],
  run: (step: LlmStep, signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  ok: (value: T) => boolean = () => true,
): Promise<ChainResult<T>> {
  if (steps.length === 0) {
    throw new Error("No LLM models configured.");
  }
  const errors: string[] = [];
  for (const step of steps) {
    const id = stepId(step);
    try {
      const value = await withTimeout((signal) => run(step, signal), timeoutMs, id);
      if (ok(value)) return { value, used: id };
      errors.push(`${id}: empty response`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`${id}: ${message}`);
    }
  }
  throw new Error(`All models failed: ${errors.join(" | ")}`);
}

function providerFor(step: LlmStep): LlmProvider {
  if (step.vendor === "openai") {
    return openaiProvider({ model: step.model, transcribeModel: step.model });
  }
  return geminiProvider({ model: step.model });
}

export class ModelBroker implements LlmProvider {
  name = "chain";
  lastUsed = "playbook";

  async transcribe(audio: Buffer, mimeType: string): Promise<PerceiveAudioResult> {
    return this.hear(audio, mimeType, "gemini");
  }

  async hear(
    audio: Buffer,
    mimeType: string,
    prefer: "gemini" | "openai",
  ): Promise<PerceiveAudioResult> {
    const result = await tryChain(
      transcribeChain(prefer),
      (step, signal) => providerFor(step).transcribe(audio, mimeType, signal),
      prefer === "openai" ? Math.min(sttTimeoutMs(), 8000) : sttTimeoutMs(),
      (value) => Boolean(value.transcript?.trim()),
    );
    this.lastUsed = result.used;
    return result.value;
  }

  async interpretImage(image: Buffer, mimeType: string): Promise<PerceiveImageResult> {
    const result = await tryChain(
      visionChain(),
      (step, signal) => providerFor(step).interpretImage(image, mimeType, signal),
      visionTimeoutMs(),
      (value) => Boolean(value.ocrText || value.caption || value.labels.length),
    );
    this.lastUsed = result.used;
    return result.value;
  }

  async canonicalShopLine(text: string, situation: Situation): Promise<string | null> {
    try {
      const result = await tryChain(
        chatChain(),
        (step, signal) => providerFor(step).canonicalShopLine(text, situation, signal),
        chatTimeoutMs(),
        (value) => Boolean(value && value.trim()),
      );
      this.lastUsed = result.used;
      return result.value;
    } catch {
      return null;
    }
  }

  async jarvisReply(input: {
    situation: Situation;
    text: string;
    mode: Mode;
  }): Promise<JarvisDraft | null> {
    try {
      const result = await tryChain(
        chatChain(),
        (step, signal) => providerFor(step).jarvisReply(input, signal),
        chatTimeoutMs(),
        (value) => Boolean(value?.gloss?.trim()),
      );
      this.lastUsed = result.used;
      return result.value;
    } catch {
      return null;
    }
  }
}

export function createBroker(): ModelBroker {
  return new ModelBroker();
}

export function describeChain() {
  return {
    chat: chatChain().map(stepId),
    transcribe: transcribeChain().map(stepId),
    vision: visionChain().map(stepId),
    timeoutMs: {
      chat: chatTimeoutMs(),
      stt: sttTimeoutMs(),
      vision: visionTimeoutMs(),
    },
  };
}
