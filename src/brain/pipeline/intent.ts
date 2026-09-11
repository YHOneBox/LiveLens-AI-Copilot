import { extractMoney } from "../parse/money";
import { matchPlaybook } from "../parse/playbook-match";
import { detectSpokenLanguage } from "../parse/language";
import { detectDomain } from "../domains/detect";
import type { Domain, Language, Mode, Region, Situation } from "../types";

export interface ClientHints {
  language?: string;
  timeZone?: string;
}

export interface InferredContext {
  language: Language;
  region: Region;
  domain: Domain;
  serviceHint?: string;
  mileage?: string;
  sceneHint?: string;
}

export interface ClassifiedUtterance {
  intent: Extract<Mode, "listen" | "ask" | "brief" | "debrief">;
  overheard: string | null;
  question: string | null;
  context: InferredContext;
}

const ASK_RE =
  /^(?:can|could|should|would|is|are|am|do|does|did|what|why|how|when|where|who|which|may i|tell me|help me|请问|請問|帮我|幫我|可不可以|能不能|可以吗|可以嗎|合理吗|合理嗎|贵吗|貴嗎|怎么办|怎麼辦|怎么说|怎麼說|要不要|告訴我|告诉我)/i;

const QUESTION_TAIL =
  /(?:[^.!?\n]+[?？]|^(?:can|should|is|what|why|how|when|where)\b.+$)/im;

const DEBRIEF_RE =
  /\b(summarize|sum up|recap|debrief|what did (?:we|they|i) (?:agree|decide|say)|so far|wrap up|回顾|总结|复盘)\b/i;

const BRIEF_RE =
  /\b(i(?:'m| am) (?:at|in|going|heading)|we(?:'re| are) (?:at|in|going)|appointment|shop visit|bring(?:ing)? (?:it|the car) in|去保养|去保養|送修|到厂|到廠)\b/i;

const HE_SAID_RE =
  /\b(?:he|she|they|the (?:mechanic|advisor|tech|guy|teacher|boss|landlord|doctor|clerk|salesperson))\s+(?:said|says|told|wants)|he said|she said|they said|他说|她说|他說|她說|师傅说|師傅說|他们说|他們說|老师说|老師說|老板说|老闆說|房东说|房東說/i;

const SCENE_RE =
  /\b(i(?:'m| am) (?:at|in|going|heading)|we(?:'re| are) (?:at|in|going)|我在|我们在|我要去|我们要去)\b/i;

export function inferContext(
  text: string,
  situation: Situation,
  hints?: ClientHints,
): InferredContext {
  const language = inferLanguage(text, situation.locale.language, hints?.language);
  const region = inferRegion(text, situation.locale.region, hints);
  const domain = detectDomain(text, situation.domain);
  const sceneHint = inferScene(text) ?? situation.sceneHint;
  return {
    language,
    region,
    domain,
    serviceHint: inferService(text) ?? situation.serviceHint,
    mileage: inferMileage(text) ?? situation.mileage,
    sceneHint,
  };
}

export function classifyUtterance(
  text: string,
  situation: Situation,
  hints?: ClientHints,
): ClassifiedUtterance {
  const trimmed = text.trim();
  const context = inferContext(trimmed, situation, hints);

  if (DEBRIEF_RE.test(trimmed) && situation.claims.length + situation.utterances.length > 0) {
    return { intent: "debrief", overheard: null, question: null, context };
  }

  const question = extractQuestion(trimmed);
  const shopHits = matchPlaybook(trimmed).length > 0;
  const money = extractMoney(trimmed).length > 0;
  const quoted = HE_SAID_RE.test(trimmed);
  const autoScene = context.domain === "auto_repair" || Boolean(inferService(trimmed));
  const shopLike = shopHits || quoted || (money && autoScene);

  if (question && shopLike) {
    const overheard = stripQuestion(trimmed, question).trim() || trimmed;
    return { intent: "ask", overheard, question, context };
  }

  if (question || looksLikeAsk(trimmed)) {
    return { intent: "ask", overheard: null, question: trimmed, context };
  }

  if (shopLike) {
    return { intent: "listen", overheard: trimmed, question: null, context };
  }

  if (autoScene && (BRIEF_RE.test(trimmed) || inferService(trimmed) || inferMileage(trimmed))) {
    return { intent: "brief", overheard: null, question: null, context };
  }

  if (SCENE_RE.test(trimmed) && context.sceneHint) {
    return { intent: "brief", overheard: null, question: null, context };
  }

  return { intent: "ask", overheard: null, question: trimmed, context };
}

export function applyContext(situation: Situation, context: InferredContext): Situation {
  return {
    ...situation,
    domain: context.domain,
    locale: { language: context.language, region: context.region },
    serviceHint: context.serviceHint ?? situation.serviceHint,
    mileage: context.mileage ?? situation.mileage,
    sceneHint: context.sceneHint ?? situation.sceneHint,
  };
}

function looksLikeAsk(text: string): boolean {
  if (/[?？]/.test(text)) return true;
  if (ASK_RE.test(text.trim())) return true;
  if (/^(hi|hey|hello|yo|嗨|哈喽|哈囉|你好|您好|在吗|在嗎)\b/i.test(text.trim())) return true;
  return false;
}

function extractQuestion(text: string): string | null {
  const marked = text.match(/[^.!?\n]*[?？]/);
  if (marked) return marked[0].trim();
  if (ASK_RE.test(text.trim()) && text.length < 180) return text.trim();
  const tail = text.match(QUESTION_TAIL);
  return tail ? tail[0].trim() : null;
}

function stripQuestion(text: string, question: string): string {
  return text.replace(question, " ").replace(/\s+/g, " ");
}

function inferLanguage(
  text: string,
  current: Language,
  hint?: string,
): Language {
  return detectSpokenLanguage(text, hint, current);
}

function inferRegion(text: string, current: Region, hints?: ClientHints): Region {
  const money = extractMoney(text);
  if (money.some((m) => m.currency === "TWD") || /NT\$|台币|台幣/.test(text)) return "TW";
  if (money.some((m) => m.currency === "GBP") || /£/.test(text)) return "UK";
  if (money.some((m) => m.currency === "AUD") || /A\$/.test(text)) return "AU";
  if (money.some((m) => m.currency === "USD") && /\$/.test(text) && current === "UNSET") {
    return "US";
  }
  if (current !== "UNSET") return current;
  return regionFromHints(hints);
}

function regionFromHints(hints?: ClientHints): Region {
  const tz = hints?.timeZone ?? "";
  if (tz === "Asia/Taipei") return "TW";
  if (tz.startsWith("Australia/")) return "AU";
  if (tz === "Europe/London") return "UK";
  if (tz.startsWith("America/")) return "US";
  const lang = hints?.language?.toLowerCase() ?? "";
  if (lang.startsWith("zh-tw") || lang === "zh-hant") return "TW";
  if (lang.startsWith("en-gb")) return "UK";
  if (lang.startsWith("en-au")) return "AU";
  if (lang.startsWith("en-us")) return "US";
  return "UNSET";
}

function inferMileage(text: string): string | undefined {
  const miles = text.match(
    /\b(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:miles|mi)\b/i,
  );
  if (miles) return `${miles[1]} miles`;
  const k = text.match(/\b(\d{2,3})\s*k\b/i);
  if (k) return `${k[1]},000 miles`;
  const km = text.match(/\b(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:km|公里)\b/i);
  if (km) return `${km[1]} km`;
  const wan = text.match(/(\d+(?:\.\d+)?)\s*(?:万|萬)\s*(?:公里|km)?/);
  if (wan) return `${wan[1]}万公里`;
  return undefined;
}

function inferScene(text: string): string | undefined {
  const m = text.match(
    /(?:i(?:'m| am)|we(?:'re| are)|我在|我们在|我要去|我们要去)\s+(?:at |in |going(?: to)? |heading(?: to)? |去)?(.{3,48}?)(?:[.!?,。！？]|$)/i,
  );
  if (!m) return undefined;
  const scene = m[1].trim();
  if (scene.length < 3) return undefined;
  return scene;
}

function inferService(text: string): string | undefined {
  const named = text.match(
    /\b(\d{2,3}k\s+service|oil change|inspection|tune[- ]up|warranty visit|60k|保養|保养|定保|验车|驗車)s?\b/i,
  );
  if (named) return named[1];
  if (/\b(?:shop|dealer|garage|修理厂|保養廠|保养厂)\b/i.test(text) && BRIEF_RE.test(text)) {
    return "shop visit";
  }
  return undefined;
}
