import { runTurn } from "./pipeline/run";
import { createSituation } from "./ids";
import { AUTO_REPAIR_PLAYBOOK } from "./playbook/auto-repair";

export { runTurn } from "./pipeline/run";
export { createSituation } from "./ids";
export { AUTO_REPAIR_PLAYBOOK, PLAYBOOK_BY_ID } from "./playbook/auto-repair";
export { regionLabel } from "./playbook";
export type {
  CaptureEvent,
  Claim,
  ClaimState,
  Mode,
  PipelineResult,
  Region,
  Situation,
  Whisper,
} from "./types";

export const BRAIN_VERSION = "0.1.0";

export function emptyVisit() {
  return createSituation();
}

/** Smoke helper for scripts and eval. */
export async function demoPadsQuote() {
  const sit = createSituation({ locale: { language: "en", region: "US" } });
  return runTurn(sit, {
    type: "text",
    text: "Pads and rotors, $890, you cannot drive this.",
    mode: "listen",
  });
}

export const PLAYBOOK_SIZE = AUTO_REPAIR_PLAYBOOK.length;
