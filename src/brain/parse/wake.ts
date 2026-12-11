const NAMES = [
  "lyra",
  "lyrah",
  "lyraa",
  "lira",
  "laira",
  "leera",
  "liera",
  "lyre",
  "lera",
  "萊拉",
  "莱拉",
  "莉拉",
  "麗拉",
  "丽拉",
  "里拉",
  "利拉",
];

const FILLER = new Set([
  "hey",
  "hi",
  "yo",
  "ok",
  "okay",
  "hello",
  "alright",
  "uh",
  "um",
  "oh",
  "please",
  "哈囉",
  "嗨",
  "嘿",
  "嗯",
  "喔",
  "哦",
  "那個",
]);

const CJK_NAME = /^(萊|莱|莉|麗|丽|里|利)拉$/;

function strip(text: string): string {
  return text
    .replace(/[.,!?，。！？:：;；'"“”‘’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function distance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const row = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) row[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const cur = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = cur;
    }
  }
  return row[n];
}

function isName(tok: string): boolean {
  const t = tok.toLowerCase();
  if (NAMES.includes(t)) return true;
  if (CJK_NAME.test(tok)) return true;
  return t[0] === "l" && t.length >= 3 && t.length <= 6 && distance(t, "lyra") <= 1;
}

export function parseWake(text: string): { woke: boolean; command: string } {
  const trimmed = text.trim();
  if (!trimmed) return { woke: false, command: "" };
  const toks = strip(trimmed).split(" ").filter(Boolean);
  let i = 0;
  while (i < toks.length && FILLER.has(toks[i].toLowerCase())) i++;
  const end = Math.min(toks.length, i + 3);
  for (let j = i; j < end; j++) {
    if (!isName(toks[j])) continue;
    const found = trimmed.match(new RegExp(toks[j], "i"));
    if (!found || found.index === undefined) continue;
    const command = trimmed
      .slice(found.index + found[0].length)
      .replace(/^[\s,，.。!！?？:：]+/, "")
      .trim();
    return { woke: true, command };
  }
  return { woke: false, command: trimmed };
}
