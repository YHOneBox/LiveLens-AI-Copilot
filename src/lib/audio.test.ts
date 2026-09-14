import { describe, expect, it } from "vitest";
import { encodeWav, rmsFloat, rmsFromTimeDomain } from "./audio";

describe("rmsFromTimeDomain", () => {
  it("is zero for a silent buffer", () => {
    expect(rmsFromTimeDomain(new Uint8Array(32).fill(128))).toBe(0);
  });

  it("rises for a loud buffer", () => {
    const buf = new Uint8Array(32);
    for (let i = 0; i < buf.length; i++) buf[i] = i % 2 ? 255 : 0;
    expect(rmsFromTimeDomain(buf)).toBeGreaterThan(0.5);
  });
});

describe("encodeWav", () => {
  it("writes a valid header for one chunk", () => {
    const blob = encodeWav([new Float32Array(8)], 16000);
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 16);
  });
});

describe("rmsFloat", () => {
  it("is zero for silence", () => {
    expect(rmsFloat(new Float32Array(16))).toBe(0);
  });
});
