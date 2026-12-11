const NAMES = [
  "lumaah",
  "loomah",
  "louma",
  "looma",
  "lumar",
  "lumas",
  "luma",
  "luna",
  "lima",
  "loma",
  "numa",
  "ruma",
  "aluma",
  "露瑪",
  "路瑪",
  "盧瑪",
  "魯瑪",
  "路馬",
  "露馬",
  "魯馬",
  "路嗎",
  "露嗎",
  "露玛",
  "路玛",
  "卢玛",
  "鲁玛",
  "鲁马",
  "多麼",
  "多么",
  "那都嘛",
  "那都嗎",
  "那都吗",
  "喇嘛",
  "拉瑪",
  "拉玛",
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

const PHONE = /^l[ouewiy]{1,3}[mn]ah?$/i;
const CJK_NAME = /^[露路盧魯卢][瑪馬嗎玛]$/;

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
  if (PHONE.test(t)) return true;
  return t[0] === "l" && t.length >= 3 && t.length <= 6 && distance(t, "luma") <= 1;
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
