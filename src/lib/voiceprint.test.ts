import { describe, expect, it } from "vitest";
import { averagePrints, classifySpeaker, cosineSimilarity } from "./voiceprint";

describe("voiceprint", () => {
  it("classifies a near-identical clip as the user", () => {
    const enrolled = averagePrints([[1, 2, 3, 4, 5, 6]]);
    const sample = averagePrints([[1.02, 2.01, 2.97, 4.05, 4.9, 6.1]]);
    expect(classifySpeaker(sample, enrolled)).toBe("user");
  });

  it("classifies a very different clip as the other person", () => {
    const enrolled = averagePrints([[8, 8, 8, 1, 1, 1]]);
    const sample = averagePrints([[1, 1, 1, 8, 8, 8]]);
    expect(cosineSimilarity(enrolled!, sample!)).toBeLessThan(0.78);
    expect(classifySpeaker(sample, enrolled)).toBe("other");
  });

  it("stays unknown without an enrolled voice", () => {
    expect(classifySpeaker([1, 2, 3], null)).toBe("unknown");
  });
});
