import type { Situation } from "./types";

export function newId(prefix: string): string {
  const n = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return `${prefix}_${n}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function createSituation(partial?: Partial<Situation>): Situation {
  const ts = nowIso();
  return {
    id: partial?.id ?? newId("sit"),
    domain: partial?.domain ?? "general",
    locale: partial?.locale ?? { language: "en", region: "UNSET" },
    createdAt: partial?.createdAt ?? ts,
    updatedAt: ts,
    serviceHint: partial?.serviceHint,
    mileage: partial?.mileage,
    sceneHint: partial?.sceneHint,
    utterances: partial?.utterances ?? [],
    visuals: partial?.visuals ?? [],
    terms: partial?.terms ?? [],
    claims: partial?.claims ?? [],
    tactics: partial?.tactics ?? [],
    suggestedAsks: partial?.suggestedAsks ?? [],
    whispers: partial?.whispers ?? [],
    decisions: partial?.decisions ?? [],
    openQuestions: partial?.openQuestions ?? [],
    consent: partial?.consent ?? { listenEnabled: false, storeRawMedia: false },
  };
}

export function cloneSituation(situation: Situation): Situation {
  return structuredClone(situation);
}
