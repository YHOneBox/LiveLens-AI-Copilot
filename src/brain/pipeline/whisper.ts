import { PLAYBOOK_BY_ID } from "../playbook/auto-repair";
import { playbookSummaryForBrief } from "../playbook";
import { isAutoScene } from "../domains/detect";
import { newId, nowIso } from "../ids";
import { assertSafeVoice } from "../voice/sanitize";
import type { JarvisDraft } from "../llm/jarvis-prompt";
import type { Claim, Mode, Situation, Tactic, Whisper } from "../types";

const STATE_RANK: Record<Claim["state"], number> = {
  pressure_tactic: 5,
  contradicted: 4,
  unusual: 3,
  unverifiable: 2,
  typical: 1,
};

export function composeWhisper(args: {
  situation: Situation;
  mode: Mode;
  newClaims: Claim[];
  newTactics: Tactic[];
  userQuestion?: string;
}): Whisper {
  const { situation, mode, newClaims, newTactics, userQuestion } = args;

  if (mode === "brief") {
    if (!isAutoScene(situation)) {
      const scene = situation.sceneHint || situation.serviceHint || "this";
      return makeWhisper({
        mode,
        gloss: `I'm with you — ${scene}.`,
        check: "I'll translate, check what I can, and help with the next line. Talk or type; I'll keep up.",
        suggestedAsk: "",
        confidence: "medium",
        claimIds: [],
      });
    }
    const where = [situation.serviceHint, situation.mileage].filter(Boolean).join(", ");
    const gloss = where
      ? `I'm with you — ${where}.`
      : "I'm with you at the shop.";
    const check = playbookSummaryForBrief(situation.locale.region);
    return makeWhisper({
      mode,
      gloss,
      check,
      suggestedAsk: "Before any extra work, can I see the inspection sheet with what’s needed vs optional?",
      confidence: "medium",
      claimIds: [],
    });
  }

  if (mode === "debrief") {
    return composeDebrief(situation);
  }

  if (mode === "ask" && userQuestion) {
    return composeAsk(situation, userQuestion);
  }

  const ranked = [...newClaims].sort(
    (a, b) => STATE_RANK[b.state] - STATE_RANK[a.state],
  );
  const primary = ranked[0];
  const tactic = newTactics[0];
  const entry = primary?.playbookId ? PLAYBOOK_BY_ID[primary.playbookId] : undefined;

  const gloss = primary
    ? entry?.gloss ?? "Here's what that means."
    : tactic
      ? "That sounded like pressure. Slow down and get it in writing."
      : isAutoScene(situation)
        ? "I heard that, but I don’t yet have a checkable auto-shop claim."
        : "Got it. I'm keeping that with us.";

  const check = primary
    ? primary.why
    : tactic
      ? tactic.why
      : isAutoScene(situation)
        ? "Ask them to name the part and the price as a line item."
        : "If you want a check, tell me the claim — a price, a rule, a 'you have to.' I'll mark what I can verify.";

  const suggestedAsk =
    tactic?.suggestedAsk ??
    entry?.suggestedAsks[0] ??
    (isAutoScene(situation)
      ? "Can you write that as a line item with the part and the price?"
      : "");

  const confidence = primary?.confidence ?? (tactic ? "medium" : "low");

  return makeWhisper({
    mode,
    gloss,
    check,
    suggestedAsk,
    confidence,
    claimIds: ranked.map((c) => c.id),
  });
}

function composeAsk(situation: Situation, question: string): Whisper {
  const q = question.toLowerCase().trim();
  const latest = situation.claims[situation.claims.length - 1];
  const safety = situation.claims.find((c) => {
    const entry = c.playbookId ? PLAYBOOK_BY_ID[c.playbookId] : undefined;
    return entry?.safetyClass === "safety_critical";
  });

  if (
    /^(hi|hey|hello|yo|嗨|哈囉|哈罗|你好|您好|在嗎|在吗)\b/.test(q) ||
    /^(you there|are you there)/.test(q)
  ) {
    const zh = situation.locale.language === "zh";
    return makeWhisper({
      mode: "ask",
      gloss: zh ? "我在。" : "I'm here.",
      check: zh
        ? "課堂、店裡、談條件、訊息、吃飯——說話或打字都可以，我會跟上。"
        : "Class, a shop, a deal, a text, dinner — talk or type. I'll pick up the scene and stay with you.",
      suggestedAsk: "",
      confidence: "high",
      claimIds: [],
    });
  }

  if (/drive home|can i drive|safe to drive|今晚开回去|开回去|開回去/.test(q)) {
    const gloss = safety
      ? "If a safety part is actually failed, a short trip can still be a bad idea."
      : "I don’t have a confirmed safety failure in this visit yet.";
    const check = safety
      ? `${safety.why} Do not ignore a real brake/tire/steering warning. Ask to see the part, then decide.`
      : "Ask what would fail on a short drive, and whether they can show the wear.";
    return makeWhisper({
      mode: "ask",
      gloss,
      check,
      suggestedAsk: "If I drive it home a short way, what exactly is the risk — and can I see the part?",
      confidence: safety ? "medium" : "low",
      claimIds: safety ? [safety.id] : [],
    });
  }

  if (/fair|expensive|too much|贵|合理/.test(q)) {
    const target = latest;
    const gloss = target?.extractedPrice
      ? `They quoted ${target.extractedPrice.raw}.`
      : "I don’t have a clear price yet.";
    const check = target?.why ?? "Ask for a written quote and compare with another shop.";
    return makeWhisper({
      mode: "ask",
      gloss,
      check,
      suggestedAsk: "Could you print the quote with parts vs labor so I can compare?",
      confidence: target?.confidence ?? "low",
      claimIds: target ? [target.id] : [],
    });
  }

  if (/urgent|need(ed)? today|必须|急/.test(q)) {
    const tactic = situation.tactics[situation.tactics.length - 1];
    const gloss = "Urgent is only as strong as the evidence.";
    const check =
      tactic?.why ??
      (safety
        ? "There is a safety-related item on the table. Ask to see it before you treat it as today-only."
        : "Nothing in this visit is confirmed as an emergency. Optional services can wait.");
    return makeWhisper({
      mode: "ask",
      gloss,
      check,
      suggestedAsk: "What happens if I wait a week — and can I see the wear or the code?",
      confidence: "medium",
      claimIds: safety ? [safety.id] : [],
    });
  }

  const zh = situation.locale.language === "zh";
  const gloss = latest ? (zh ? "我記下了。" : "I've got that.") : zh ? "我在。" : "I'm here.";
  const check = latest
    ? latest.why
    : zh
      ? "眼前的事直接跟我說。我會翻譯、能核對的就核對，並幫你接下句。"
      : "Anything in front of you — say it. I'll translate, check what I can, and help you answer.";
  const ask = PLAYBOOK_BY_ID[latest?.playbookId ?? ""]?.suggestedAsks[0] ?? "";
  return makeWhisper({
    mode: "ask",
    gloss,
    check,
    suggestedAsk: ask,
    confidence: latest?.confidence ?? "low",
    claimIds: latest ? [latest.id] : [],
  });
}

function composeDebrief(situation: Situation): Whisper {
  const unusual = situation.claims.filter(
    (c) => c.state === "unusual" || c.state === "pressure_tactic" || c.state === "contradicted",
  );
  const typical = situation.claims.filter((c) => c.state === "typical");
  const gloss = `This visit had ${situation.claims.length} checkable item${situation.claims.length === 1 ? "" : "s"}.`;
  const checkParts: string[] = [];
  if (typical.length) checkParts.push(`Lined up with typical shop practice: ${typical.length}.`);
  if (unusual.length) {
    checkParts.push(
      `Worth a second look: ${unusual.map((c) => PLAYBOOK_BY_ID[c.playbookId ?? ""]?.title ?? "an item").join(", ")}.`,
    );
  }
  if (situation.tactics.length) {
    checkParts.push("There was pressure or bundling language. Approve line items, not a vibe.");
  }
  if (checkParts.length === 0) {
    checkParts.push("Not much was checkable. Keep the written quote.");
  }
  return makeWhisper({
    mode: "debrief",
    gloss,
    check: checkParts.join(" "),
    suggestedAsk: unusual.length
      ? "Could I get this in writing, including what is optional?"
      : "",
    confidence: unusual.length ? "medium" : "low",
    claimIds: situation.claims.map((c) => c.id),
  });
}

function makeWhisper(input: {
  mode: Mode;
  gloss: string;
  check: string;
  suggestedAsk: string;
  confidence: Whisper["confidence"];
  claimIds: string[];
}): Whisper {
  return {
    id: newId("wsp"),
    createdAt: nowIso(),
    gloss: assertSafeVoice(input.gloss),
    check: assertSafeVoice(input.check),
    suggestedAsk: assertSafeVoice(input.suggestedAsk),
    confidence: input.confidence,
    claimIds: input.claimIds,
    mode: input.mode,
  };
}

export function whisperFromJarvis(
  mode: Mode,
  draft: JarvisDraft,
  claimIds: string[] = [],
): Whisper {
  return makeWhisper({
    mode,
    gloss: draft.gloss,
    check: draft.check,
    suggestedAsk: draft.suggestedAsk,
    confidence: draft.confidence,
    claimIds,
  });
}
