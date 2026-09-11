import type { Language } from "../types";

/** Detect English vs Chinese from the words themselves, not from the UI toggle. */
export function detectSpokenLanguage(
  text: string,
  whisperLang?: string,
  fallback: Language = "en",
): Language {
  const zh = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const en = (text.match(/[A-Za-z]/g) ?? []).length;
  if (zh > 0 && zh >= Math.max(2, en * 0.25)) return "zh";
  if (en >= 3 && zh === 0) return "en";
  const w = (whisperLang ?? "").toLowerCase();
  if (w.startsWith("zh") || w.includes("chinese")) return "zh";
  if (w.startsWith("en") || w.includes("english")) return "en";
  if (zh > 0) return "zh";
  if (en > 0) return "en";
  return fallback;
}
