import type { CaptureEvent, PipelineResult, Situation } from "@/brain/types";

export async function postTurn(
  situation: Situation | null,
  event: CaptureEvent,
): Promise<PipelineResult & { provider?: string }> {
  const res = await fetch("/api/turn", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ situation, event }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Turn failed");
  return json;
}

export async function transcribeAudio(blob: Blob, hint?: "wake"): Promise<{
  transcript: string;
  language?: string;
}> {
  const form = new FormData();
  const ext = blob.type.includes("mp4")
    ? "mp4"
    : blob.type.includes("mpeg")
      ? "mp3"
      : blob.type.includes("wav")
        ? "wav"
        : "webm";
  form.append("file", blob, `clip.${ext}`);
  if (hint) form.append("hint", hint);
  const res = await fetch("/api/transcribe", { method: "POST", body: form });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Transcription unavailable");
  }
  return {
    transcript: json.transcript as string,
    language: json.language as string | undefined,
  };
}

export async function seeImage(blob: Blob): Promise<{
  ocrText: string;
  labels: string[];
  caption: string;
  kind: "photo" | "invoice" | "warning_light" | "part" | "keyframe";
}> {
  const form = new FormData();
  form.append("file", blob, "frame.jpg");
  const res = await fetch("/api/see", { method: "POST", body: form });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.error || "Vision unavailable");
  }
  return json;
}
