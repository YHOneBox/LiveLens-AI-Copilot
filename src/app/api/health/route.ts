import { NextResponse } from "next/server";
import { getProviderName, hasLlm } from "@/brain/llm/provider";
import { PLAYBOOK_SIZE } from "@/brain";

export async function GET() {
  const chain = hasLlm()
    ? (await import("@/brain/llm/chain")).describeChain()
    : { chat: [], transcribe: [], vision: [], timeoutMs: { chat: 0, stt: 0, vision: 0 } };
  return NextResponse.json({
    ok: true,
    brain: "LiveLens-AI-Copilot",
    playbookEntries: PLAYBOOK_SIZE,
    llm: hasLlm() ? getProviderName() : "none",
    chain,
  });
}
