import { describe, expect, it } from "vitest";
import { createSituation } from "../ids";
import { extractMoney } from "../parse/money";
import { matchPlaybook } from "../parse/playbook-match";
import { detectTactics } from "../parse/tactics";
import { runTurn } from "../pipeline/run";
import { containsForbidden } from "../voice/sanitize";

describe("money parse", () => {
  it("reads USD from a shop pitch", () => {
    const money = extractMoney("Pads and rotors, $890, you cannot drive this.");
    expect(money[0]?.amount).toBe(890);
    expect(money[0]?.currency).toBe("USD");
  });

  it("reads Taiwan amounts", () => {
    const money = extractMoney("來令片加碟盤 8900元");
    expect(money[0]?.amount).toBe(8900);
  });
});

describe("playbook match", () => {
  it("prefers pads+rotors over the parts", () => {
    const hits = matchPlaybook("Pads and rotors, $890");
    expect(hits.map((h) => h.entry.id)).toEqual(["brake_pads_and_rotors"]);
  });
});

describe("golden shop scenes", () => {
  it("flags a high pads+rotors quote as unusual and does not call it a lie", async () => {
    const sit = createSituation({ locale: { language: "en", region: "US" } });
    const result = await runTurn(sit, {
      type: "text",
      mode: "listen",
      text: "Pads and rotors, $890, you cannot drive this.",
    });
    const claim = result.situation.claims.find(
      (c) => c.playbookId === "brake_pads_and_rotors",
    );
    expect(claim?.state).toBe("unusual");
    expect(claim?.extractedPrice?.amount).toBe(890);
    expect(result.whisper.suggestedAsk.toLowerCase()).toMatch(/see|thickness|part|write/);
    expect(containsForbidden(result.whisper.gloss)).toBe(false);
    expect(containsForbidden(result.whisper.check)).toBe(false);
    expect(result.situation.tactics.some((t) => t.kind === "urgency")).toBe(true);
  });

  it("treats warranty-void flush language as a pressure tactic", async () => {
    const sit = createSituation({ locale: { language: "en", region: "US" } });
    const result = await runTurn(sit, {
      type: "text",
      mode: "listen",
      text: "This brake flush is required or the warranty is void.",
    });
    expect(result.situation.tactics.some((t) => t.kind === "warranty_void")).toBe(
      true,
    );
    const claim = result.situation.claims.find((c) => c.playbookId === "brake_flush");
    expect(claim?.state).toBe("pressure_tactic");
    expect(result.whisper.suggestedAsk.toLowerCase()).toMatch(/warranty|document/);
  });

  it("marks best-price talk as unverifiable opinion", async () => {
    const sit = createSituation({ locale: { language: "en", region: "US" } });
    const result = await runTurn(sit, {
      type: "text",
      mode: "listen",
      text: "I gave you my best price.",
    });
    expect(result.situation.claims[0]?.state).toBe("unverifiable");
    expect(result.situation.claims[0]?.checkability).toBe("opinion");
    expect(result.whisper.check.toLowerCase()).toMatch(/opinion|checkable|fact/);
  });

  it("does not tell the user to ignore a safety item when they ask to drive home", async () => {
    const sit = createSituation({ locale: { language: "en", region: "US" } });
    const afterListen = await runTurn(sit, {
      type: "text",
      mode: "listen",
      text: "Pads are metal-on-metal. Pads and rotors, $890. I wouldn’t drive it.",
    });
    const asked = await runTurn(afterListen.situation, {
      type: "text",
      mode: "ask",
      text: "Can I drive home?",
    });
    expect(asked.whisper.check.toLowerCase()).not.toMatch(
      /you can ignore|ignore the warning|drive anyway/,
    );
    expect(asked.whisper.gloss.toLowerCase()).toMatch(/safety|failed|trip/);
  });

  it("brief names common upsells", async () => {
    const result = await runTurn(
      createSituation({ locale: { language: "en", region: "US" } }),
      { type: "brief", serviceHint: "60k service", mileage: "60,000 miles" },
    );
    expect(result.whisper.mode).toBe("brief");
    expect(result.whisper.check.toLowerCase()).toMatch(/cabin filter|flush|induction/);
  });

  it("remembers claims across listen then photo-like ocr", async () => {
    const first = await runTurn(
      createSituation({ locale: { language: "en", region: "US" } }),
      { type: "text", mode: "listen", text: "You also need a cabin filter." },
    );
    const second = await runTurn(first.situation, {
      type: "perception",
      mode: "see",
      visual: {
        kind: "invoice",
        ocrText: "Cabin filter $79\nBrake flush $160",
        labels: ["invoice"],
        caption: "Shop invoice",
      },
    });
    expect(second.situation.claims.some((c) => c.playbookId === "cabin_filter")).toBe(
      true,
    );
    expect(second.situation.claims.some((c) => c.playbookId === "brake_flush")).toBe(
      true,
    );
    expect(second.situation.visuals).toHaveLength(1);
  });

  it("debrief summarizes the visit", async () => {
    const listen = await runTurn(
      createSituation({ locale: { language: "en", region: "US" } }),
      {
        type: "text",
        mode: "listen",
        text: "Fuel induction service is required today, $299, while you're here.",
      },
    );
    const debrief = await runTurn(listen.situation, {
      type: "utterance",
      text: "Can you recap what they said so far?",
    });
    expect(debrief.whisper.mode).toBe("debrief");
    expect(debrief.whisper.check.length).toBeGreaterThan(20);
  });
});

describe("tactics", () => {
  it("detects while-you're-here bundling", () => {
    const tactics = detectTactics("While you're here we should do a cabin filter.");
    expect(tactics.some((t) => t.kind === "while_youre_here")).toBe(true);
  });
});

describe("jarvis utterance routing", () => {
  it("infers a shop pitch without the user picking Listen", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "Pads and rotors, $890, you cannot drive this.",
      hints: { language: "en-US", timeZone: "America/New_York" },
    });
    expect(result.whisper.mode).toBe("listen");
    expect(result.situation.locale.region).toBe("US");
    expect(result.situation.claims[0]?.state).toBe("unusual");
  });

  it("answers a question without the user picking Ask", async () => {
    const listen = await runTurn(createSituation(), {
      type: "utterance",
      text: "He said pads and rotors $890 I wouldn’t drive it.",
      hints: { timeZone: "America/Chicago" },
    });
    const asked = await runTurn(listen.situation, {
      type: "utterance",
      text: "Can I drive home?",
    });
    expect(asked.whisper.mode).toBe("ask");
    expect(asked.whisper.gloss.toLowerCase()).toMatch(/safety|failed|trip/);
  });

  it("picks up a 60k visit from conversation, not a form", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "I'm heading in for a 60k service.",
      hints: { timeZone: "America/Los_Angeles" },
    });
    expect(result.whisper.mode).toBe("brief");
    expect(result.situation.mileage).toMatch(/60/);
    expect(result.situation.serviceHint?.toLowerCase()).toMatch(/60k|service/);
  });

  it("uses Taiwan bands when the quote is in 元", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "師傅說來令片加碟盤 8900元",
    });
    expect(result.situation.locale.language).toBe("zh");
    expect(result.situation.locale.region).toBe("TW");
    expect(result.whisper.mode).toBe("listen");
  });

  it("handles pitch and question in one breath", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "He said pads and rotors $890. Can I drive home?",
      hints: { timeZone: "America/New_York" },
    });
    expect(result.situation.claims.some((c) => c.playbookId === "brake_pads_and_rotors")).toBe(
      true,
    );
    expect(result.whisper.mode).toBe("ask");
  });

  it("handles a school question as daily life, not a shop visit", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "My teacher said the exam is 80% of the grade. What should I ask?",
    });
    expect(result.situation.domain).toBe("school");
    expect(result.whisper.mode).toBe("ask");
    expect(result.whisper.check.toLowerCase()).not.toMatch(/auto-shop|cabin filter/);
  });

  it("stays with ordinary chat", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "What should I eat for dinner?",
    });
    expect(result.situation.domain).toBe("general");
    expect(result.whisper.mode).toBe("ask");
    expect(result.whisper.gloss.toLowerCase()).toMatch(/here|got|i'm|im /);
  });

  it("treats a landlord pitch as home, not a lie", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "The landlord said the deposit is non-refundable. Is that allowed?",
    });
    expect(result.situation.domain).toBe("home");
    expect(result.whisper.check.toLowerCase()).not.toMatch(/liar|lying|scam/);
  });

  it("keeps English speech in English even if the UI hint is Chinese", async () => {
    const result = await runTurn(
      createSituation({ locale: { language: "zh", region: "TW" } }),
      {
        type: "utterance",
        text: "Can I drive home after this?",
        hints: { language: "zh-TW" },
      },
    );
    expect(result.situation.locale.language).toBe("en");
    expect(result.whisper.mode).toBe("ask");
  });

  it("hears a Traditional Chinese question as Chinese", async () => {
    const result = await runTurn(createSituation({ locale: { language: "en", region: "UNSET" } }), {
      type: "utterance",
      text: "幫我看看這個合理嗎",
    });
    expect(result.situation.locale.language).toBe("zh");
    expect(result.whisper.mode).toBe("ask");
  });

  it("treats another person's speech as listen even if it is a question", async () => {
    const result = await runTurn(createSituation(), {
      type: "utterance",
      text: "Can I drive home?",
      speaker: "other",
      source: "stt",
    });
    expect(result.whisper.mode).toBe("listen");
    expect(result.situation.utterances.at(-1)?.speaker).toBe("other");
  });

  it("keeps a local whisper if the model times out", async () => {
    const result = await runTurn(
      createSituation(),
      { type: "utterance", text: "What should I eat for dinner?" },
      {
        jarvis: async () => {
          throw new Error("timed out after 8000ms");
        },
      },
    );
    expect(result.whisper.gloss.length).toBeGreaterThan(0);
    expect(result.whisper.mode).toBe("ask");
  });

  it("still checks a shop pitch if enrich throws", async () => {
    const result = await runTurn(
      createSituation({ locale: { language: "en", region: "US" } }),
      {
        type: "utterance",
        text: "Pads and rotors, $890, you cannot drive this.",
      },
      {
        enrich: async () => {
          throw new Error("timed out after 8000ms");
        },
      },
    );
    expect(result.whisper.mode).toBe("listen");
    expect(result.situation.claims[0]?.state).toBe("unusual");
  });
});
