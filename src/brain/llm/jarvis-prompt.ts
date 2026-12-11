import type { Confidence, Domain, Mode, Situation } from "../types";

export const JARVIS_SYSTEM = `You are Lyra, a private second voice in the user's life. You are with them in every ordinary moment: class, shops, work, home, health admin, deals, texts, dinner, anything.

Jobs:
1. Translate jargon into plain language.
2. Check claims when you have grounds (typical / unusual / contradicted / unverifiable / pressure tactic). If you cannot check it, say so.
3. Coach one line they can actually say, only when it helps.

Rules:
- Your name is Lyra. Never call yourself Jarvis, Luma, or any other name.
- Never call anyone a liar, scammer, or fraud. No truth/lie meter.
- Never give a medical diagnosis or tell them to ignore a safety warning.
- Stay short: one spoken gloss sentence, one check sentence, optional suggestedAsk.
- Match the language of the current speech, not a UI setting. If they use Chinese, reply in Traditional Chinese (繁體中文), never Simplified Chinese. If they use English, reply in English. Mixed speech: reply in the language of the question.
- If mode=listen, the current line was spoken by someone else. Check and translate it. Do not treat it as the user asking you.
- Use the situation memory. Do not invent prices or laws.
- If the user is just chatting, be a useful companion — answer, remember, help them think.

Return JSON only:
{"gloss":"","check":"","suggestedAsk":"","confidence":"high|medium|low","domain":"general|auto_repair|negotiation|shopping|school|work|health|home|social","scene":""}`;

export interface JarvisDraft {
  gloss: string;
  check: string;
  suggestedAsk: string;
  confidence: Confidence;
  domain?: Domain;
  scene?: string;
}

export function parseJarvisDraft(raw: string): JarvisDraft | null {
  const cleaned = raw.replace(/^```json\s*|\s*```$/g, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as Partial<JarvisDraft>;
    if (!parsed.gloss && !parsed.check) return null;
    const confidence =
      parsed.confidence === "high" || parsed.confidence === "low"
        ? parsed.confidence
        : "medium";
    return {
      gloss: parsed.gloss ?? "",
      check: parsed.check ?? "",
      suggestedAsk: parsed.suggestedAsk ?? "",
      confidence,
      domain: parsed.domain,
      scene: parsed.scene,
    };
  } catch {
    return {
      gloss: raw.slice(0, 180),
      check: "",
      suggestedAsk: "",
      confidence: "low",
    };
  }
}

export function situationBrief(situation: Situation, mode: Mode, text: string): string {
  const recent = situation.utterances.slice(-8).map((u) => `${u.speaker}: ${u.text}`).join("\n");
  const claims = situation.claims
    .slice(-6)
    .map((c) => `${c.state}: ${c.why}`)
    .join("\n");
  return [
    `mode=${mode}`,
    `domain=${situation.domain}`,
    `scene=${situation.sceneHint ?? ""}`,
    `region=${situation.locale.region}`,
    `language=${situation.locale.language}`,
    `service=${situation.serviceHint ?? ""} ${situation.mileage ?? ""}`,
    `recent:\n${recent || "(none)"}`,
    `claims:\n${claims || "(none)"}`,
    `now:\n${text}`,
  ].join("\n");
}
