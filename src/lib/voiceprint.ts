export type VoicePrint = number[];

const STORAGE_KEY = "livelens_ai_copilot_voice_print";

export function averagePrints(samples: number[][]): VoicePrint | null {
  if (samples.length === 0) return null;
  const n = samples[0].length;
  const out = new Array(n).fill(0);
  for (const sample of samples) {
    for (let i = 0; i < n; i++) out[i] += sample[i] ?? 0;
  }
  for (let i = 0; i < n; i++) out[i] /= samples.length;
  const mag = Math.sqrt(out.reduce((s, v) => s + v * v, 0)) || 1;
  return out.map((v) => v / mag);
}

export function cosineSimilarity(a: VoicePrint, b: VoicePrint): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  return d === 0 ? 0 : dot / d;
}

export function classifySpeaker(
  sample: VoicePrint | null,
  enrolled: VoicePrint | null,
): "user" | "other" | "unknown" {
  if (!sample || !enrolled) return "unknown";
  const score = cosineSimilarity(sample, enrolled);
  if (score >= 0.9) return "user";
  if (score <= 0.78) return "other";
  return "unknown";
}

export function loadEnrolledPrint(): VoicePrint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) && parsed.every((n) => typeof n === "number")
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export function saveEnrolledPrint(print: VoicePrint): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(print));
}

export function clearEnrolledPrint(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}
