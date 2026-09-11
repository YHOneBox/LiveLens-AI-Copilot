import { newId } from "../ids";
import { extractMoney, pickPrimaryPrice } from "../parse/money";
import { matchPlaybook } from "../parse/playbook-match";
import { detectTactics } from "../parse/tactics";
import type { Claim, Situation, Tactic, Term, Utterance } from "../types";

export interface UnderstandResult {
  utterances: Utterance[];
  terms: Term[];
  claims: Claim[];
  tactics: Tactic[];
}

export function understandText(args: {
  situation: Situation;
  text: string;
  speaker: Utterance["speaker"];
  source: Utterance["source"];
  modeHint?: "ask" | "listen" | "see" | "brief";
}): UnderstandResult {
  const { situation, text, speaker, source } = args;
  const utterance: Utterance = {
    id: newId("utt"),
    speaker,
    text: text.trim(),
    source,
  };

  if (args.modeHint === "ask" || speaker === "user") {
    return {
      utterances: [utterance],
      terms: [],
      claims: [],
      tactics: [],
    };
  }

  const hits = matchPlaybook(text);
  const money = extractMoney(text);
  const preferred =
    situation.locale.region === "TW"
      ? "TWD"
      : situation.locale.region === "UK"
        ? "GBP"
        : situation.locale.region === "AU"
          ? "AUD"
          : "USD";
  const price = pickPrimaryPrice(money, preferred);
  const tactics = detectTactics(text);

  const terms: Term[] = hits.map((hit) => ({
    jargon: hit.matched,
    plain: hit.entry.gloss,
    playbookId: hit.entry.id,
  }));

  const claims: Claim[] = hits.map((hit) => ({
    id: newId("clm"),
    text: text.trim(),
    speaker,
    checkability: "factual",
    state: "unverifiable",
    confidence: "medium",
    why: "Not scored yet.",
    evidence: [{ source: "transcript", detail: `Matched “${hit.matched}” (${hit.entry.title}).` }],
    playbookId: hit.entry.id,
    extractedPrice: price,
  }));

  if (claims.length === 0 && price) {
    claims.push({
      id: newId("clm"),
      text: text.trim(),
      speaker,
      checkability: "factual",
      state: "unverifiable",
      confidence: "low",
      why: "A price was mentioned without a matching service in the playbook.",
      evidence: [{ source: "transcript", detail: `Heard ${price.raw}.` }],
      extractedPrice: price,
    });
  }

  if (claims.length === 0 && tactics.some((t) => t.kind === "best_price")) {
    claims.push({
      id: newId("clm"),
      text: text.trim(),
      speaker,
      checkability: "opinion",
      state: "unverifiable",
      confidence: "high",
      why: "“Best price” is an opinion, not a checkable fact.",
      evidence: [{ source: "transcript", detail: "Opinion language about price quality." }],
    });
  }

  return { utterances: [utterance], terms, claims, tactics };
}
