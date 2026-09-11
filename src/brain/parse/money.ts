import type { MoneyAmount } from "../types";

const MONEY_PATTERNS: Array<{ re: RegExp; currency: string }> = [
  { re: /(?:USD|US\$)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi, currency: "USD" },
  { re: /\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g, currency: "USD" },
  { re: /(?:NT\$|TWD)\s*([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)/gi, currency: "TWD" },
  { re: /£\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g, currency: "GBP" },
  { re: /A\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g, currency: "AUD" },
  { re: /([0-9]{1,3}(?:,[0-9]{3})*|[0-9]{3,6})\s*(?:元|块钱|塊)/g, currency: "TWD" },
  { re: /\b([0-9]{2,5})\s*(?:dollars|bucks|usd)\b/gi, currency: "USD" },
];

export function extractMoney(text: string): MoneyAmount[] {
  const found: MoneyAmount[] = [];
  const seen = new Set<string>();
  for (const { re, currency } of MONEY_PATTERNS) {
    re.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) {
      const raw = match[0];
      const amount = Number(match[1].replace(/,/g, ""));
      if (!Number.isFinite(amount) || amount <= 0) continue;
      const key = `${currency}:${amount}:${match.index}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ amount, currency, raw });
    }
  }
  return found;
}

export function pickPrimaryPrice(
  amounts: MoneyAmount[],
  preferredCurrency?: string,
): MoneyAmount | undefined {
  if (amounts.length === 0) return undefined;
  if (preferredCurrency) {
    const match = amounts.find((a) => a.currency === preferredCurrency);
    if (match) return match;
  }
  return amounts.slice().sort((a, b) => b.amount - a.amount)[0];
}

export function normalizeText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim();
}
