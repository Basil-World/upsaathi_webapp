import { internalQuery, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { SignSet } from "./signs";
import { synthesizeWav } from "./speaker";
import { vScope, type Scope } from "./access";
import { findClip, voiceKey } from "./clips";

// On-device sign reader (device/ folder, LicheeRV Nano): the board downloads the
// signs taught in the app plus one speech clip per sign, then recognises and speaks
// them offline. GET /api/device-bundle (http.ts) returns:
//   { version, signs: [{name, speak, samples: [{landmarks, aspect}]}],
//     audio: [{text, file, url | null, error?}] }
// `version` changes whenever the signs, their examples, the language or the voice (part of the
// file names) change, so the
// board only re-downloads when something is new. Clips are made once per phrase and
// voice (clips.ts) and reused, so repeated downloads cost no extra TTS.

// New clips generated per download; the rest come on the next download
const MAX_NEW_CLIPS_PER_REQUEST = 25;

export type DeviceBundle = {
  version: string;
  signs: SignSet;
  audio: { text: string; file: string; url: string | null; error?: string }[];
};

/** Short stable hash (FNV-1a, 32-bit) used for file names and the bundle version. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export const cachedClips = internalQuery({
  args: { teddy: vScope, texts: v.array(v.string()) },
  handler: async (ctx, args) => {
    const out: { text: string; url: string | null }[] = [];
    for (const text of args.texts) {
      const row = await findClip(ctx, args.teddy, text);
      out.push({ text, url: row ? await ctx.storage.getUrl(row.storageId) : null });
    }
    return out;
  },
});

export async function buildDeviceBundle(ctx: ActionCtx, teddy: Scope): Promise<DeviceBundle> {
  const signs: SignSet = await ctx.runQuery(internal.signs.getSignSet, { teddy });
  const texts = [...new Set(signs.map((s) => s.speak))];
  const cached = await ctx.runQuery(internal.deviceBundle.cachedClips, { teddy, texts });

  let made = 0;
  const audio: DeviceBundle["audio"] = [];
  for (const { text, url } of cached) {
    const voice = voiceKey(text);
    const file = `${hash(`${voice}|${text}`)}.wav`;
    if (url) {
      audio.push({ text, file, url });
      continue;
    }
    if (made >= MAX_NEW_CLIPS_PER_REQUEST) {
      audio.push({ text, file, url: null, error: "not generated yet, download again" });
      continue;
    }
    made++;
    try {
      const wav = await synthesizeWav(text);
      const storageId = await ctx.storage.store(new Blob([wav], { type: "audio/wav" }));
      const saved: string | null = await ctx.runMutation(internal.speech.keep, { teddy, text, voice, storageId });
      audio.push({ text, file, url: saved });
    } catch (e) {
      audio.push({ text, file, url: null, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
    }
  }

  const version = hash(
    JSON.stringify({ signs, clips: audio.map((a) => [a.file, a.url !== null]) }),
  );
  return { version, signs, audio };
}
