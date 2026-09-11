import { NextResponse } from "next/server";
import { createSituation } from "@/brain/ids";
import { createTurnBroker, hasLlm } from "@/brain/llm/provider";
import { runTurn } from "@/brain/pipeline/run";
import type { CaptureEvent, Situation } from "@/brain/types";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: { situation?: Situation | null; event?: CaptureEvent };
  try {
    body = (await req.json()) as { situation?: Situation | null; event?: CaptureEvent };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body?.event) {
    return NextResponse.json({ error: "Missing event" }, { status: 400 });
  }

  try {
    const { broker } = hasLlm() ? await createTurnBroker() : { broker: null };
    const result = await runTurn(body.situation ?? createSituation(), body.event, {
      enrich:
        broker && body.event.type !== "brief" && body.event.type !== "debrief"
          ? async ({ situation, text }) => broker.canonicalShopLine(text, situation)
          : undefined,
      jarvis: broker
        ? ({ situation, text, mode }) => broker.jarvisReply({ situation, text, mode })
        : undefined,
    });

    return NextResponse.json({
      ...result,
      provider: broker?.lastUsed ?? "playbook",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Turn failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
