import { AUTO_REPAIR_PLAYBOOK } from "../playbook/auto-repair";
import type { PlaybookEntry } from "../types";
import { normalizeText } from "../parse/money";

export interface PlaybookHit {
  entry: PlaybookEntry;
  matched: string;
}

function escapeRe(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasPattern(alias: string): RegExp {
  const trimmed = alias.trim();
  if (/[^a-zA-Z0-9]/.test(trimmed) && !/[a-zA-Z]/.test(trimmed)) {
    return new RegExp(escapeRe(trimmed), "i");
  }
  return new RegExp(`(?:^|[^a-z0-9])${escapeRe(trimmed)}(?:$|[^a-z0-9])`, "i");
}

export function matchPlaybook(text: string): PlaybookHit[] {
  const hay = normalizeText(text);
  const hits: PlaybookHit[] = [];
  for (const entry of AUTO_REPAIR_PLAYBOOK) {
    const aliases = [...entry.aliases, ...entry.zhAliases].sort(
      (a, b) => b.length - a.length,
    );
    for (const alias of aliases) {
      if (aliasPattern(alias).test(hay)) {
        hits.push({ entry, matched: alias });
        break;
      }
    }
  }
  hits.sort((a, b) => b.entry.specificity - a.entry.specificity);
  return dedupeHits(hits);
}

function dedupeHits(hits: PlaybookHit[]): PlaybookHit[] {
  const ids = new Set<string>();
  const out: PlaybookHit[] = [];
  for (const hit of hits) {
    if (ids.has(hit.entry.id)) continue;
    ids.add(hit.entry.id);
    out.push(hit);
  }
  // Prefer the combo entry over its parts when both match.
  const hasCombo = out.some((h) => h.entry.id === "brake_pads_and_rotors");
  if (hasCombo) {
    return out.filter(
      (h) => h.entry.id !== "brake_pads" && h.entry.id !== "brake_rotors",
    );
  }
  const hasCel = out.some((h) => h.entry.id === "o2_sensor_cel");
  if (hasCel) {
    return out;
  }
  return out;
}
