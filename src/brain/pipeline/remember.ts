import { cloneSituation, nowIso } from "../ids";
import type { Claim, Situation, Tactic, Term, Utterance, Visual, Whisper } from "../types";

export function remember(args: {
  situation: Situation;
  utterances?: Utterance[];
  visuals?: Visual[];
  terms?: Term[];
  claims?: Claim[];
  tactics?: Tactic[];
  whisper?: Whisper;
  serviceHint?: string;
  mileage?: string;
  sceneHint?: string;
}): Situation {
  const next = cloneSituation(args.situation);
  next.updatedAt = nowIso();
  if (args.serviceHint) next.serviceHint = args.serviceHint;
  if (args.mileage) next.mileage = args.mileage;
  if (args.sceneHint) next.sceneHint = args.sceneHint;
  if (args.utterances) next.utterances.push(...args.utterances);
  if (args.visuals) next.visuals.push(...args.visuals);
  if (args.terms) next.terms = mergeTerms(next.terms, args.terms);
  if (args.claims) next.claims = mergeClaims(next.claims, args.claims);
  if (args.tactics) next.tactics.push(...args.tactics);
  if (args.whisper) {
    next.whispers.push(args.whisper);
    if (args.whisper.suggestedAsk) {
      const exists = next.suggestedAsks.some((s) => s.text === args.whisper!.suggestedAsk);
      if (!exists) {
        next.suggestedAsks.push({
          text: args.whisper.suggestedAsk,
          why: args.whisper.check,
        });
      }
    }
  }
  return next;
}

function mergeTerms(existing: Term[], incoming: Term[]): Term[] {
  const keys = new Set(existing.map((t) => `${t.jargon}::${t.playbookId ?? ""}`));
  const out = [...existing];
  for (const term of incoming) {
    const key = `${term.jargon}::${term.playbookId ?? ""}`;
    if (keys.has(key)) continue;
    keys.add(key);
    out.push(term);
  }
  return out;
}

function mergeClaims(existing: Claim[], incoming: Claim[]): Claim[] {
  const out = [...existing];
  for (const claim of incoming) {
    const dup = out.find(
      (c) =>
        c.playbookId &&
        c.playbookId === claim.playbookId &&
        c.extractedPrice?.amount === claim.extractedPrice?.amount,
    );
    if (dup) {
      const idx = out.indexOf(dup);
      out[idx] = { ...dup, ...claim, id: dup.id };
      continue;
    }
    out.push(claim);
  }
  return out;
}
