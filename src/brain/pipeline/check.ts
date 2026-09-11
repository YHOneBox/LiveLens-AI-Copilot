import { PLAYBOOK_BY_ID } from "../playbook/auto-repair";
import type { Claim, ClaimState, Confidence, Situation } from "../types";

const OVER_BAND = 1.3;
const UNDER_BAND = 0.6;

export function checkClaims(situation: Situation, claims: Claim[]): Claim[] {
  return claims.map((claim) => scoreClaim(situation, claim));
}

function scoreClaim(situation: Situation, claim: Claim): Claim {
  if (claim.checkability === "opinion") {
    return {
      ...claim,
      state: "unverifiable",
      confidence: "high",
      why: claim.why || "This is an opinion, not a checkable fact.",
    };
  }

  const entry = claim.playbookId ? PLAYBOOK_BY_ID[claim.playbookId] : undefined;
  const region = situation.locale.region;
  const band =
    entry && region !== "UNSET" ? entry.priceBands[region] : undefined;
  const fallbackBand = entry?.priceBands.US;
  const usedBand = band ?? fallbackBand;
  const price = claim.extractedPrice;

  let state: ClaimState = "unverifiable";
  let confidence: Confidence = "medium";
  let why = "";
  const evidence = [...claim.evidence];

  if (entry) {
    evidence.push({
      source: "playbook",
      detail: `${entry.title}: ${entry.whenTypical}`,
    });
  }

  if (price && usedBand && price.currency === usedBand.currency) {
    evidence.push({
      source: "price_band",
      detail: `Quoted ${price.raw}. Typical ${usedBand.currency} ${usedBand.min}–${usedBand.max} (${usedBand.note}).`,
    });
    if (price.amount > usedBand.max * OVER_BAND) {
      state = "unusual";
      confidence = region === "UNSET" ? "low" : "high";
      why = `${entry?.title ?? "This item"} at ${price.raw} is above typical ${usedBand.currency} ${usedBand.min}–${usedBand.max}. ${entry?.whenUnusual ?? ""}`.trim();
    } else if (price.amount < usedBand.min * UNDER_BAND) {
      state = "unusual";
      confidence = "medium";
      why = `${price.raw} is well below the typical band ${usedBand.currency} ${usedBand.min}–${usedBand.max}. Confirm what is included.`;
    } else {
      state = "typical";
      confidence = region === "UNSET" ? "low" : "medium";
      why = `${entry?.title ?? "This item"} at ${price.raw} sits near typical ${usedBand.currency} ${usedBand.min}–${usedBand.max}. ${entry?.whenTypical ?? ""}`.trim();
    }
  } else if (entry && !price) {
    state = "typical";
    confidence = "medium";
    why = `${entry.gloss} ${entry.whenTypical}`;
    if (entry.safetyClass === "upsell") {
      state = "unusual";
      why = `${entry.gloss} ${entry.whenUnusual}`;
    }
    if (entry.safetyClass === "optional") {
      state = "unusual";
      confidence = "medium";
      why = `${entry.title} is often optional. ${entry.whenUnusual}`;
    }
  } else if (price && !entry) {
    state = "unverifiable";
    confidence = "low";
    why = `Heard ${price.raw} but could not match a known service. Ask for a written line item.`;
  }

  const photoSupport = situation.visuals.some(
    (v) =>
      (v.ocrText && claim.playbookId && v.ocrText.toLowerCase().includes(claim.playbookId.replace(/_/g, " "))) ||
      v.labels.some((label) =>
        entry?.aliases.some((a) => label.toLowerCase().includes(a.toLowerCase())),
      ),
  );
  if (photoSupport) {
    evidence.push({ source: "photo", detail: "A photo/OCR in this visit mentions the same item." });
    if (state === "unverifiable") state = "typical";
  }

  if (region === "UNSET" && price) {
    confidence = confidence === "high" ? "medium" : "low";
    why = `${why} Region is not set, so the money check is only a rough band.`.trim();
  }

  return {
    ...claim,
    state,
    confidence,
    why: why || claim.why,
    evidence,
    typicalPrice: usedBand && region !== "UNSET" ? { ...usedBand, region } : usedBand ? { ...usedBand, region: "US (fallback)" } : undefined,
  };
}

export function applyTacticsToClaims(claims: Claim[], tacticKinds: string[]): Claim[] {
  if (tacticKinds.length === 0) return claims;
  return claims.map((claim) => {
    if (tacticKinds.includes("warranty_void") && claim.playbookId) {
      return {
        ...claim,
        state: "pressure_tactic" as ClaimState,
        confidence: "high" as Confidence,
        why: `${claim.why} Warranty-void language is a document question, not proof the work is required.`,
      };
    }
    return claim;
  });
}
