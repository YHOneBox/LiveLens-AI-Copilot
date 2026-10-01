import type { LlmProvider } from "./provider";
import type { PerceiveImageResult, Situation } from "../types";
import { JARVIS_SYSTEM, parseJarvisDraft, situationBrief } from "./jarvis-prompt";
import type { Mode } from "../types";

const BASE = () => (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
const KEY = () => process.env.OPENAI_API_KEY || "";
const MODEL = () => process.env.OPENAI_MODEL || "gpt-4o-mini";
const TRANSCRIBE = () => process.env.OPENAI_TRANSCRIBE_MODEL || "whisper-1";

async function openaiFetch(path: string, init: RequestInit): Promise<Response> {
  const res = await fetch(`${BASE()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${KEY()}`,
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenAI ${path} ${res.status}: ${body.slice(0, 400)}`);
  }
  return res;
}

export function openaiProvider(
  opts: { model?: string; transcribeModel?: string } = {},
): LlmProvider {
  const chatModel = () => opts.model || MODEL();
  const sttModel = () => opts.transcribeModel || TRANSCRIBE();

  return {
    name: `openai:${chatModel()}`,
    async transcribe(audio, mimeType, signal) {
      const form = new FormData();
      const ext = mimeType.includes("mp4")
        ? "mp4"
        : mimeType.includes("wav")
          ? "wav"
          : mimeType.includes("mpeg")
            ? "mp3"
            : "webm";
      form.append(
        "file",
        new Blob([new Uint8Array(audio)], { type: mimeType }),
        `audio.${ext}`,
      );
      form.append("model", sttModel());
      form.append(
        "prompt",
        "The speaker may say the name Luma, then a request. English, Traditional Chinese, or mixed. Luma。",
      );
      const tryFormat = async (responseFormat: "verbose_json" | "json") => {
        const body = new FormData();
        form.forEach((value, key) => body.append(key, value));
        body.set("response_format", responseFormat);
        return (await (
          await openaiFetch("/audio/transcriptions", {
            method: "POST",
            body,
            signal,
          })
        ).json()) as { text?: string; language?: string };
      };
      try {
        const json = await tryFormat("verbose_json");
        return {
          transcript: json.text?.trim() ?? "",
          language: json.language,
        };
      } catch (err) {
        if (signal?.aborted) throw err;
        const json = await tryFormat("json");
        return { transcript: json.text?.trim() ?? "" };
      }
    },
    async interpretImage(image, mimeType, signal) {
      const b64 = image.toString("base64");
      const json = (await (
        await openaiFetch("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: chatModel(),
            temperature: 0.1,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content:
                  "You read photos from daily life: invoices, screens, contracts, parts, notes. Return JSON {ocrText, labels, caption, kind}. kind is photo|invoice|warning_light|part|keyframe. Never call anyone a liar. Extract prices and line items into ocrText.",
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "Extract any invoice text, prices, parts, and what this photo is.",
                  },
                  {
                    type: "image_url",
                    image_url: { url: `data:${mimeType};base64,${b64}` },
                  },
                ],
              },
            ],
          }),
          signal,
        })
      ).json()) as { choices: Array<{ message: { content: string } }> };
      return parseImageJson(json.choices[0]?.message?.content ?? "{}");
    },
    async canonicalShopLine(text, _situation: Situation, signal) {
      const json = (await (
        await openaiFetch("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: chatModel(),
            temperature: 0,
            messages: [
              {
                role: "system",
                content:
                  "Rewrite professional or salesy speech as one short canonical line naming the thing and the price if present. If casual chat, return the original. Never say lying, scam, or fraud.",
              },
              { role: "user", content: text },
            ],
          }),
          signal,
        })
      ).json()) as { choices: Array<{ message: { content: string } }> };
      return json.choices[0]?.message?.content?.trim() || null;
    },
    async jarvisReply(
      { situation, text, mode }: { situation: Situation; text: string; mode: Mode },
      signal,
    ) {
      const json = (await (
        await openaiFetch("/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: chatModel(),
            temperature: 0.3,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: JARVIS_SYSTEM },
              { role: "user", content: situationBrief(situation, mode, text) },
            ],
          }),
          signal,
        })
      ).json()) as { choices: Array<{ message: { content: string } }> };
      return parseJarvisDraft(json.choices[0]?.message?.content ?? "");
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
