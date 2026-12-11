import { describe, expect, it } from "vitest";
import { parseWake } from "./wake";

describe("parseWake", () => {
  it("hears Lyra alone", () => {
    expect(parseWake("Lyra")).toEqual({ woke: true, command: "" });
  });

  it("hears a command in the same breath", () => {
    expect(parseWake("Lyra what's for dinner")).toEqual({
      woke: true,
      command: "what's for dinner",
    });
  });

  it("hears hey Lyra", () => {
    expect(parseWake("Hey Lyra, is this fair?")).toEqual({
      woke: true,
      command: "is this fair?",
    });
  });

  it("ignores Lyra late in a sentence", () => {
    expect(parseWake("the brand is called lyra paints")).toEqual({
      woke: false,
      command: "the brand is called lyra paints",
    });
  });

  it("hears the Chinese name", () => {
    expect(parseWake("萊拉")).toEqual({ woke: true, command: "" });
    expect(parseWake("莱拉")).toEqual({ woke: true, command: "" });
    expect(parseWake("嗨 萊拉 今晚吃什麼")).toEqual({
      woke: true,
      command: "今晚吃什麼",
    });
  });

  it("hears likely speech-to-text misses", () => {
    expect(parseWake("Lira")).toEqual({ woke: true, command: "" });
    expect(parseWake("Lyre")).toEqual({ woke: true, command: "" });
    expect(parseWake("Hello")).toEqual({ woke: false, command: "Hello" });
    expect(parseWake("you're a liar")).toEqual({
      woke: false,
      command: "you're a liar",
    });
  });

  it("does not wake on the old name", () => {
    expect(parseWake("Luma")).toEqual({ woke: false, command: "Luma" });
    expect(parseWake("多麼")).toEqual({ woke: false, command: "多麼" });
    expect(parseWake("露瑪")).toEqual({ woke: false, command: "露瑪" });
  });

  it("hears common STT misses", () => {
    expect(parseWake("Hey lira, what's for dinner")).toEqual({
      woke: true,
      command: "what's for dinner",
    });
    expect(parseWake("um lyra")).toEqual({ woke: true, command: "" });
    expect(parseWake("alright Lyra help me")).toEqual({
      woke: true,
      command: "help me",
    });
  });
});
