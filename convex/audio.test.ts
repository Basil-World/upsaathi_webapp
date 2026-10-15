import { describe, expect, test } from "vitest";
import { FIRMWARE_GAIN, TARGET_PEAK, boostLoudness } from "./audio";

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
describe("boostLoudness", () => {
  const quiet = Array.from({ length: 1600 }, (_, i) => Math.round(Math.sin(i / 5) * (i < 800 ? 12000 : 3000)));

  test("one plain gain: waveform shape is unchanged, peak hits the target, no clipping after the firmware gain", () => {
    const out = samplesOf(boostLoudness(wav(quiet)));
    const gain = Math.max(...out.map(Math.abs)) / 12000;
    expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(TARGET_PEAK);
    expect(Math.max(...out.map(Math.abs)) * FIRMWARE_GAIN).toBeLessThan(32767);
    expect(gain).toBeGreaterThan(1.2);
    // linear: every sample scaled by the same factor (no saturation)
    quiet.forEach((s, i) => expect(Math.abs(out[i] - s * gain)).toBeLessThan(2));
  });

  test("gain is capped for very quiet audio", () => {
    const out = samplesOf(boostLoudness(wav(quiet.map((s) => Math.round(s / 20)))));
    expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(Math.round((12000 / 20) * 3) + 1);
  });

  test("audio that is already loud, silence and non-WAV data are left alone", () => {
    const loud = wav([TARGET_PEAK + 500, -TARGET_PEAK, 100]);
    expect(boostLoudness(loud)).toBe(loud);
    const silence = wav(new Array(100).fill(3));
    expect(boostLoudness(silence)).toBe(silence);
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(boostLoudness(junk)).toBe(junk);
  });
});
