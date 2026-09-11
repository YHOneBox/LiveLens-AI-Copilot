import type { Tactic } from "../types";
import { newId } from "../ids";
import { normalizeText } from "../parse/money";

interface TacticPattern {
  kind: Tactic["kind"];
  re: RegExp;
  why: string;
  suggestedAsk: string;
}

const PATTERNS: TacticPattern[] = [
  {
    kind: "warranty_void",
    re: /warranty\s+(?:is\s+)?void|void(?:s)?\s+the\s+warranty|warranty\s+won'?t\s+cover/i,
    why: "Shops sometimes pitch extra services as required to keep a warranty. That is usually a document question, not an emergency.",
    suggestedAsk: "Which warranty document says this service is required?",
  },
  {
    kind: "urgency",
    re: /cannot drive|can'?t drive|wouldn'?t drive|don'?t drive (?:it|this)|leave it here|today or|before you leave|not safe to drive/i,
    why: "Urgency can be real on brakes/tires/steering. It should come with something you can see or measure.",
    suggestedAsk: "Can you show me the worn part or the measurement before I approve?",
  },
  {
    kind: "fear",
    re: /engine will (?:blow|be destroyed|seize)|new engine|replace the engine|you'?ll be stranded|could die on the (?:road|highway)/i,
    why: "Catastrophic language is a cue to slow down and ask for a test or a code, unless a safety part is actually failed.",
    suggestedAsk: "What test or code shows that, and is there a smaller first step?",
  },
  {
    kind: "best_price",
    re: /best price|good deal|special today|while supplies|I'?m doing you a favor|lowest I can go/i,
    why: "Price quality is not a checkable fact unless you have another quote or a known band.",
    suggestedAsk: "Could you write the line items so I can compare with another shop?",
  },
  {
    kind: "while_youre_here",
    re: /while (?:you'?re|you are) here|since we'?re in there|might as well|as long as it'?s up|package (?:deal|today)/i,
    why: "Bundling extra items during a visit is common. Each item still needs its own reason.",
    suggestedAsk: "Which of these is needed now versus optional for later?",
  },
  {
    kind: "bundling",
    re: /required (?:service|maintenance) package|multi[- ]point|we (?:always|have to) (?:do|replace) both/i,
    why: "Packages mix real inspection with optional work. Split them.",
    suggestedAsk: "Can I get the required item separately from the package?",
  },
];

export function detectTactics(text: string): Tactic[] {
  const hay = normalizeText(text);
  const out: Tactic[] = [];
  for (const pattern of PATTERNS) {
    if (pattern.re.test(hay)) {
      out.push({
        id: newId("tac"),
        kind: pattern.kind,
        text: hay,
        why: pattern.why,
        suggestedAsk: pattern.suggestedAsk,
      });
    }
  }
  return out;
}
