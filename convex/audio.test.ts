import { describe, expect, test } from "vitest";
import { FIRMWARE_GAIN, PEAK_CEILING, maximizeLoudness } from "./audio";

function wav(samples: number[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(out.buffer);
  const ascii = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  ascii(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); ascii(8, "WAVE");
  ascii(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ascii(36, "data"); v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, s, true));
  return out;
}
const samplesOf = (w: Uint8Array) => {
  const v = new DataView(w.buffer, w.byteOffset);
  return Array.from({ length: (w.length - 44) / 2 }, (_, i) => v.getInt16(44 + i * 2, true));
};
const rms = (xs: number[]) => Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / xs.length);

describe("maximizeLoudness", () => {
  // quiet speech-like signal: a sine at ~25% of full scale with a softer tail
  const quiet = Array.from({ length: 1600 }, (_, i) => Math.round(Math.sin(i / 5) * (i < 800 ? 8000 : 2500)));

  test("peaks reach the ceiling but never clip after the firmware's x1.2", () => {
    const out = samplesOf(maximizeLoudness(wav(quiet)));
    const peak = Math.max(...out.map(Math.abs));
    expect(peak).toBe(PEAK_CEILING);
    expect(peak * FIRMWARE_GAIN).toBeLessThan(32767);
  });

  test("speech gets much louder, quiet parts more than peaks", () => {
    const out = samplesOf(maximizeLoudness(wav(quiet)));
    expect(rms(out) / rms(quiet)).toBeGreaterThan(3); // > +9.5 dB overall
    const tailGain = rms(out.slice(800)) / rms(quiet.slice(800));
    const headGain = rms(out.slice(0, 800)) / rms(quiet.slice(0, 800));
    expect(tailGain).toBeGreaterThan(headGain); // soft parts lifted more
  });

  test("header untouched; silence and non-WAV data pass through", () => {
    const input = wav(quiet);
    expect(Array.from(maximizeLoudness(input).subarray(0, 44))).toEqual(Array.from(input.subarray(0, 44)));
    const silence = wav(new Array(100).fill(0));
    expect(maximizeLoudness(silence)).toBe(silence);
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(maximizeLoudness(junk)).toBe(junk);
  });
});
