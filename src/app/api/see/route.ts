import { NextResponse } from "next/server";
import { createTurnBroker, hasLlm } from "@/brain/llm/provider";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!hasLlm()) {
    return NextResponse.json(
      {
        error:
          "No vision key configured. You can still paste invoice text. Add OPENAI_API_KEY or GEMINI_API_KEY for photos.",
        ocrText: "",
        labels: [],
        caption: "",
        kind: "photo",
      },
      { status: 503 },
    );
  }
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing image file" }, { status: 400 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const { broker } = await createTurnBroker();
  try {
    const result = await broker.interpretImage(buf, file.type || "image/jpeg");
    return NextResponse.json({ ...result, provider: broker.lastUsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Vision failed";
    return NextResponse.json({ error: message, kind: "photo" }, { status: 504 });
  }
}
