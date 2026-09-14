import type { LlmProvider } from "./provider";
import type { PerceiveImageResult, Situation } from "../types";
import { JARVIS_SYSTEM, parseJarvisDraft, situationBrief } from "./jarvis-prompt";
import type { Mode } from "../types";

const MODEL = () => process.env.GEMINI_MODEL || "gemini-2.0-flash";
const KEY = () => process.env.GEMINI_API_KEY || "";

async function geminiGenerate(
  parts: unknown[],
  opts: { model?: string; signal?: AbortSignal; temperature?: number } = {},
) {
  const model = opts.model || MODEL();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${KEY()}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: opts.temperature ?? 0.1 },
    }),
    signal: opts.signal,
  });
  if (!res.ok) {
    throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 400)}`);
  }
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
}

export function geminiProvider(opts: { model?: string } = {}): LlmProvider {
  const model = () => opts.model || MODEL();

  return {
    name: `gemini:${model()}`,
    async transcribe(audio, mimeType, signal) {
      const b64 = audio.toString("base64");
      const text = await geminiGenerate(
        [
          {
            text: "Transcribe this audio. It may be English, Traditional Chinese, or mixed. Return only the transcript. 可為英文或繁體中文。",
          },
          { inlineData: { mimeType, data: b64 } },
        ],
        { model: model(), signal },
      );
      const raw = (text ?? "").trim();
      if (
        !raw ||
        /可為英文或繁體中文|Return only the transcript|Transcribe this audio|haven't provided any audio/i.test(
          raw,
        )
      ) {
        return { transcript: "" };
      }
      return { transcript: raw };
    },
    async interpretImage(image, mimeType, signal) {
      const b64 = image.toString("base64");
      const text = await geminiGenerate(
        [
          {
            text: 'Read this daily-life photo (invoice, screen, note, part). Return JSON only: {"ocrText":"","labels":[],"caption":"","kind":"photo|invoice|warning_light|part"}. Never call anyone a liar.',
          },
          { inlineData: { mimeType, data: b64 } },
        ],
        { model: model(), signal },
      );
      const cleaned = text.replace(/^```json\s*|\s*```$/g, "");
      return parseImageJson(cleaned);
    },
    async canonicalShopLine(text, _situation: Situation, signal) {
      const out = await geminiGenerate(
        [
          {
            text: `Rewrite professional or salesy speech as one short canonical line naming the thing and price if present. If casual chat, return the original. Never say lying, scam, or fraud.\n\n${text}`,
          },
        ],
        { model: model(), signal, temperature: 0 },
      );
      return out.trim() || null;
    },
    async jarvisReply(
      { situation, text, mode }: { situation: Situation; text: string; mode: Mode },
      signal,
    ) {
      const out = await geminiGenerate(
        [{ text: `${JARVIS_SYSTEM}\n\n${situationBrief(situation, mode, text)}` }],
        { model: model(), signal, temperature: 0.3 },
      );
      return parseJarvisDraft(out.replace(/^```json\s*|\s*```$/g, ""));
    },
  };
}

function parseImageJson(raw: string): PerceiveImageResult {
  try {
    const parsed = JSON.parse(raw) as Partial<PerceiveImageResult>;
    return {
      ocrText: parsed.ocrText ?? "",
      labels: parsed.labels ?? [],
      caption: parsed.caption ?? raw.slice(0, 280),
      kind:
        parsed.kind === "invoice" ||
        parsed.kind === "warning_light" ||
        parsed.kind === "part" ||
        parsed.kind === "keyframe"
          ? parsed.kind
          : "photo",
    };
  } catch {
    return {
      ocrText: raw,
      labels: [],
      caption: raw.slice(0, 280),
      kind: "photo",
    };
  }
}
