import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function audioResponse(buf: Buffer, type: string) {
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": type,
      "Cache-Control": "no-store",
    },
  });
}

async function geminiSpeak(text: string, lang: string): Promise<Buffer | null> {
  const key = process.env.GEMINI_API_KEY || "";
  if (!key) return null;
  const models = [
    process.env.GEMINI_TTS_MODEL,
    "gemini-2.5-flash-preview-tts",
    "gemini-3.1-flash-tts-preview",
  ].filter((m): m is string => Boolean(m));
  const spoken =
    lang === "zh"
      ? `用自然的台灣繁體中文朗讀，不要加額外的字：${text}`
      : `Read this aloud naturally, no extra words: ${text}`;
  for (const model of models) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: spoken }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
              },
            },
          }),
        },
      );
      if (!res.ok) continue;
      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      const data = part?.inlineData?.data;
      if (!data) continue;
      const raw = Buffer.from(data, "base64");
      const mime = part?.inlineData?.mimeType ?? "";
      if (/audio\/(mpeg|mp3|wav|mp4)/i.test(mime)) return raw;
      const rate = Number(/rate=(\d+)/i.exec(mime)?.[1] ?? 24000);
      return pcmToWav(raw, rate);
    } catch {
      continue;
    }
  }
  return null;
}

async function openaiSpeak(text: string): Promise<Buffer | null> {
  const key = process.env.OPENAI_API_KEY || "";
  if (!key) return null;
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const models = [
    process.env.OPENAI_TTS_MODEL,
    "gpt-4o-mini-tts",
    "tts-1",
  ].filter((m): m is string => Boolean(m));
  for (const model of models) {
    try {
      const res = await fetch(`${base}/audio/speech`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          voice: process.env.OPENAI_TTS_VOICE || "nova",
          input: text,
          response_format: "mp3",
        }),
      });
      if (!res.ok) continue;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      continue;
    }
  }
  return null;
}

export async function POST(req: Request) {
  let body: { text?: string; lang?: string } = {};
  try {
    body = (await req.json()) as { text?: string; lang?: string };
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  const text = (body.text ?? "").trim().slice(0, 500);
  if (!text) return NextResponse.json({ error: "empty" }, { status: 400 });
  const lang = body.lang === "zh" ? "zh" : "en";
  const gemini = await geminiSpeak(text, lang);
  if (gemini) return audioResponse(gemini, "audio/wav");
  const openai = await openaiSpeak(text);
  if (openai) return audioResponse(openai, "audio/mpeg");
  return NextResponse.json({ error: "no tts" }, { status: 503 });
}
