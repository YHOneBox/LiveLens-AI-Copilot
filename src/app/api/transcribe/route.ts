import { NextResponse } from "next/server";
import { createTurnBroker, hasLlm } from "@/brain/llm/provider";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasLlm()) {
    return NextResponse.json(
      {
        error:
          "No OPENAI_API_KEY or GEMINI_API_KEY. Voice still works as typed text; add a key for speech-to-text.",
        transcript: "",
      },
      { status: 503 },
    );
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing audio file" }, { status: 400 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const { broker } = await createTurnBroker();
  const prefer = form.get("hint") === "wake" ? "openai" : "gemini";
  try {
    const result = await broker.hear(buf, file.type || "audio/webm", prefer);
    const preview = (result.transcript ?? "").trim().slice(0, 80);
    if (preview) console.log("stt", preview);
    return NextResponse.json({ ...result, provider: broker.lastUsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Transcription failed";
    console.error("stt fail", message.slice(0, 180));
    return NextResponse.json({ error: message, transcript: "" }, { status: 504 });
  }
}
