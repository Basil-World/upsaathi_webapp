// Makes speech WAVs louder without distorting them.
//
// Google TTS output peaks at roughly 40% of full scale. We apply one plain gain
// (no saturation or compression, which made the small speaker crackle) so the peak
// lands at TARGET_PEAK; the firmware then multiplies by its own x1.2 and the peak
// stays below full scale, so nothing clips.

// firmware/teddy_integrated: volume_level 1.2, then clamped to int16
export const FIRMWARE_GAIN = 1.2;
export const TARGET_PEAK = Math.floor((32767 / FIRMWARE_GAIN) * 0.9); // ~90% of full scale after the firmware gain
const MAX_GAIN = 3; // don't blow up very quiet audio (and its noise)

/** Byte offset and length of the "data" chunk of a 16-bit PCM WAV, or null. */
function findPcmData(wav: Uint8Array): { offset: number; length: number } | null {
  if (wav.length < 12) return null;
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
  const tag = (o: number) => String.fromCharCode(wav[o], wav[o + 1], wav[o + 2], wav[o + 3]);
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let bitsPerSample = 16;
  let pos = 12;
  while (pos + 8 <= wav.length) {
    const id = tag(pos);
    const size = view.getUint32(pos + 4, true);
    if (id === "fmt " && pos + 24 <= wav.length) {
      if (view.getUint16(pos + 8, true) !== 1) return null; // not plain PCM
      bitsPerSample = view.getUint16(pos + 22, true);
    }
    if (id === "data") {
      if (bitsPerSample !== 16) return null;
      const length = Math.min(size, wav.length - pos - 8) & ~1;
      return { offset: pos + 8, length };
    }
    pos += 8 + size + (size & 1);
  }
  return null;
}

/** Returns a louder copy of a 16-bit PCM WAV (plain gain); other formats are returned unchanged. */
export function boostLoudness(wav: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  const data = findPcmData(wav);
  if (!data || data.length === 0) return wav;
  const out = new Uint8Array(wav); // copy
  const view = new DataView(out.buffer, data.offset, data.length);
  const n = data.length / 2;

  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(view.getInt16(i * 2, true)));
  if (peak < 64) return wav; // silence: nothing to boost
  const gain = Math.min(MAX_GAIN, TARGET_PEAK / peak);
  if (gain <= 1) return wav; // already loud enough

  for (let i = 0; i < n; i++) {
    view.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(view.getInt16(i * 2, true) * gain))), true);
  }
  return out;
}
