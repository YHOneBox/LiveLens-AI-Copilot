import { describe, expect, it } from "vitest";
import { parseWake } from "./wake";

describe("parseWake", () => {
  it("hears Luma alone", () => {
    expect(parseWake("Luma")).toEqual({ woke: true, command: "" });
  });

  it("hears a command in the same breath", () => {
    expect(parseWake("Luma what's for dinner")).toEqual({
      woke: true,
      command: "what's for dinner",
    });
  });

  it("hears hey Luma", () => {
    expect(parseWake("Hey Luma, is this fair?")).toEqual({
      woke: true,
      command: "is this fair?",
    });
  });

  it("ignores Luma late in a sentence", () => {
    expect(parseWake("the brand is called luma paints")).toEqual({
      woke: false,
      command: "the brand is called luma paints",
    });
  });

  it("hears the Chinese name", () => {
    expect(parseWake("露瑪")).toEqual({ woke: true, command: "" });
    expect(parseWake("露玛")).toEqual({ woke: true, command: "" });
    expect(parseWake("嗨 露瑪 今晚吃什麼")).toEqual({
      woke: true,
      command: "今晚吃什麼",
    });
  });

  it("hears the iPhone mishearings of the name", () => {
    expect(parseWake("多麼")).toEqual({ woke: true, command: "" });
    expect(parseWake("那都嘛")).toEqual({ woke: true, command: "" });
    expect(parseWake("Hello")).toEqual({ woke: false, command: "Hello" });
  });

  it("hears common STT misses", () => {
    expect(parseWake("Luna")).toEqual({ woke: true, command: "" });
    expect(parseWake("Hey luna, what's for dinner")).toEqual({
      woke: true,
      command: "what's for dinner",
    });
    expect(parseWake("um luma")).toEqual({ woke: true, command: "" });
    expect(parseWake("alright Luma help me")).toEqual({
      woke: true,
      command: "help me",
    });
  });
});
