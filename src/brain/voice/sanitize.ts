const FORBIDDEN =
  /\b(liars?|lying|lie detector|polygraph|scam(?:mer)?|fraud(?:ulent)?|he'?s lying|she'?s lying|they are lying)\b/gi;

const REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bscam confirmed\b/gi, "this pitch is off-pattern"],
  [/\b(this is a )?scam\b/gi, "this is unusual — verify before agreeing"],
  [/\blying\b/gi, "unverifiable"],
  [/\bliar\b/gi, "the claim"],
];

export function containsForbidden(text: string): boolean {
  FORBIDDEN.lastIndex = 0;
  return FORBIDDEN.test(text);
}

export function sanitizeVoice(text: string): string {
  let out = text;
  for (const [re, to] of REPLACEMENTS) {
    out = out.replace(re, to);
  }
  return out.replace(/\s+/g, " ").trim();
}

export function assertSafeVoice(text: string): string {
  return sanitizeVoice(text);
}
