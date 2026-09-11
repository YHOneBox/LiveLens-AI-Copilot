import { describe, expect, it } from "vitest";
import { detectSpokenLanguage } from "./language";

describe("spoken language", () => {
  it("detects English from letters, ignoring a Chinese Whisper tag", () => {
    expect(detectSpokenLanguage("Can I drive home after this?", "zh")).toBe("en");
  });

  it("detects Chinese from characters, ignoring an English Whisper tag", () => {
    expect(detectSpokenLanguage("這個價錢合理嗎", "en")).toBe("zh");
  });

  it("reads Whisper chinese as zh when the transcript is short", () => {
    expect(detectSpokenLanguage("嗯", "chinese", "en")).toBe("zh");
  });

  it("keeps mixed speech as Chinese when Han characters dominate", () => {
    expect(detectSpokenLanguage("這個 brake 合理嗎")).toBe("zh");
  });
});
