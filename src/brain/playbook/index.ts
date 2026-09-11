import type { Region } from "../types";
import { AUTO_REPAIR_PLAYBOOK } from "./auto-repair";

export { AUTO_REPAIR_PLAYBOOK, PLAYBOOK_BY_ID } from "./auto-repair";

export function regionLabel(region: Region): string {
  switch (region) {
    case "US":
      return "United States";
    case "TW":
      return "Taiwan";
    case "UK":
      return "United Kingdom";
    case "AU":
      return "Australia";
    default:
      return "Not set";
  }
}

export function playbookSummaryForBrief(region: Region): string {
  const upsells = AUTO_REPAIR_PLAYBOOK.filter((e) => e.safetyClass === "upsell" || e.id === "cabin_filter" || e.id === "brake_flush" || e.id === "transmission_flush" || e.id === "fuel_induction")
    .map((e) => e.title)
    .slice(0, 6);
  const localeNote =
    region === "UNSET"
      ? "Set your region for tighter price bands."
      : `Price checks use ${regionLabel(region)} independent-shop ranges.`;
  return `Common extra-work pitches: ${upsells.join(", ")}. Ask for the inspection sheet before approving extras. ${localeNote}`;
}
