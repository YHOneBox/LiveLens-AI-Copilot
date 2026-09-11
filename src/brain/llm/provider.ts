import type { PerceiveAudioResult, PerceiveImageResult, Mode, Situation } from "../types";
import type { JarvisDraft } from "./jarvis-prompt";

export interface LlmProvider {
  name: string;
  transcribe(
    audio: Buffer,
    mimeType: string,
    signal?: AbortSignal,
  ): Promise<PerceiveAudioResult>;
  interpretImage(
    image: Buffer,
    mimeType: string,
    signal?: AbortSignal,
  ): Promise<PerceiveImageResult>;
  canonicalShopLine(
    text: string,
    situation: Situation,
    signal?: AbortSignal,
  ): Promise<string | null>;
  jarvisReply(
    input: {
      situation: Situation;
      text: string;
      mode: Mode;
    },
    signal?: AbortSignal,
  ): Promise<JarvisDraft | null>;
}

export function hasLlm(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY);
}

export function getProviderName(): "openai" | "gemini" | "chain" | "none" {
  const openai = Boolean(process.env.OPENAI_API_KEY);
  const gemini = Boolean(process.env.GEMINI_API_KEY);
  if (gemini && openai) return "chain";
  if (gemini) return "gemini";
  if (openai) return "openai";
  return "none";
}

export async function getProvider(): Promise<LlmProvider | null> {
  if (!hasLlm()) return null;
  const { createBroker } = await import("./chain");
  return createBroker();
}

export async function createTurnBroker() {
  const { createBroker, describeChain } = await import("./chain");
  return { broker: createBroker(), chain: describeChain() };
}
