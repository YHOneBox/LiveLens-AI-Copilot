export type Domain =
  | "general"
  | "auto_repair"
  | "negotiation"
  | "shopping"
  | "school"
  | "work"
  | "health"
  | "home"
  | "social";
export type Confidence = "high" | "medium" | "low";
export type ClaimState =
  | "typical"
  | "unusual"
  | "contradicted"
  | "unverifiable"
  | "pressure_tactic";
export type Checkability = "factual" | "opinion" | "unverifiable";
export type Speaker = "other" | "user" | "unknown";
export type SafetyClass =
  | "safety_critical"
  | "maintenance"
  | "optional"
  | "upsell"
  | "inspection";
export type Mode = "brief" | "listen" | "ask" | "see" | "debrief";
export type Region = "US" | "TW" | "UK" | "AU" | "UNSET";
export type Language = "en" | "zh";

export interface MoneyAmount {
  amount: number;
  currency: string;
  raw: string;
}

export interface PriceBand {
  currency: string;
  min: number;
  max: number;
  note: string;
}

export interface PlaybookEntry {
  id: string;
  title: string;
  aliases: string[];
  zhAliases: string[];
  safetyClass: SafetyClass;
  gloss: string;
  whenTypical: string;
  whenUnusual: string;
  suggestedAsks: string[];
  priceBands: Partial<Record<Exclude<Region, "UNSET">, PriceBand>>;
  specificity: number;
}

export interface Utterance {
  id: string;
  speaker: Speaker;
  text: string;
  t0Ms?: number;
  t1Ms?: number;
  confidence?: number;
  source: "typed" | "stt" | "ocr" | "ask" | "brief";
}

export interface Visual {
  id: string;
  kind: "photo" | "keyframe" | "invoice" | "warning_light" | "part";
  caption?: string;
  ocrText?: string;
  labels: string[];
}

export interface Term {
  jargon: string;
  plain: string;
  playbookId?: string;
}

export interface ClaimEvidence {
  source: "playbook" | "photo" | "transcript" | "price_band" | "user";
  detail: string;
}

export interface Claim {
  id: string;
  text: string;
  speaker: Speaker;
  checkability: Checkability;
  state: ClaimState;
  confidence: Confidence;
  why: string;
  evidence: ClaimEvidence[];
  playbookId?: string;
  extractedPrice?: MoneyAmount;
  typicalPrice?: PriceBand & { region: string };
}

export interface Tactic {
  id: string;
  kind:
    | "urgency"
    | "warranty_void"
    | "bundling"
    | "fear"
    | "best_price"
    | "while_youre_here";
  text: string;
  why: string;
  suggestedAsk: string;
}

export interface Whisper {
  id: string;
  createdAt: string;
  gloss: string;
  check: string;
  suggestedAsk: string;
  confidence: Confidence;
  claimIds: string[];
  mode: Mode;
}

export interface SuggestedAsk {
  text: string;
  why: string;
}

export interface Situation {
  id: string;
  domain: Domain;
  locale: { language: Language; region: Region };
  createdAt: string;
  updatedAt: string;
  serviceHint?: string;
  mileage?: string;
  sceneHint?: string;
  utterances: Utterance[];
  visuals: Visual[];
  terms: Term[];
  claims: Claim[];
  tactics: Tactic[];
  suggestedAsks: SuggestedAsk[];
  whispers: Whisper[];
  decisions: string[];
  openQuestions: string[];
  consent: { listenEnabled: boolean; storeRawMedia: boolean };
}

export type CaptureEvent =
  | {
      type: "text";
      text: string;
      speaker?: Speaker;
      mode?: Extract<Mode, "listen" | "ask">;
    }
  | {
      type: "perception";
      mode: Extract<Mode, "listen" | "ask" | "see">;
      speaker?: Speaker;
      transcript?: string;
      visual?: Omit<Visual, "id">;
    }
  | {
      type: "brief";
      serviceHint: string;
      mileage?: string;
    }
  | { type: "debrief" }
  | {
      type: "utterance";
      text: string;
      source?: "typed" | "stt";
      speaker?: Speaker;
      hints?: { language?: string; timeZone?: string };
    };

export interface PerceiveAudioResult {
  transcript: string;
  language?: string;
  confidence?: number;
}

export interface PerceiveImageResult {
  ocrText: string;
  labels: string[];
  caption: string;
  kind: Visual["kind"];
}

export interface PipelineResult {
  situation: Situation;
  whisper: Whisper;
  /** Fast first line; UI can show this before `check`. */
  gloss: string;
}
