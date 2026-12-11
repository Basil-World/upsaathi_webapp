import { internalMutation, internalQuery, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { SignSet } from "./signs";
import { synthesizeWav } from "./speaker";

// On-device sign reader (device/ folder, LicheeRV Nano): the board downloads the
// signs taught in the app plus one speech clip per sign, then recognises and speaks
// them offline. GET /api/device-bundle (http.ts) returns:
//   { version, signs: [{name, speak, samples: [{landmarks, aspect}]}],
//     audio: [{text, file, url | null, error?}] }
// `version` changes whenever the signs, their examples or the voice change, so the
// board only re-downloads when something is new. Clips are made once per phrase and
// voice (device_audio) and reused, so repeated downloads cost no extra TTS.

// New clips generated per download; the rest come on the next download
const MAX_NEW_CLIPS_PER_REQUEST = 25;

export type DeviceBundle = {
  version: string;
  signs: SignSet;
  audio: { text: string; file: string; url: string | null; error?: string }[];
};

const voiceKey = () => `${process.env.GOOGLE_TTS_LANGUAGE || "en-IN"}|${process.env.GOOGLE_TTS_VOICE || ""}`;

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
  args: { texts: v.array(v.string()), voice: v.string() },
  handler: async (ctx, args) => {
    const out: { text: string; url: string | null }[] = [];
    for (const text of args.texts) {
      const row = await ctx.db
        .query("device_audio")
        .withIndex("by_text_and_voice", (q) => q.eq("text", text).eq("voice", args.voice))
        .first();
      out.push({ text, url: row ? await ctx.storage.getUrl(row.storageId) : null });
    }
    return out;
  },
});

export const saveClip = internalMutation({
  args: { text: v.string(), voice: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("device_audio")
      .withIndex("by_text_and_voice", (q) => q.eq("text", args.text).eq("voice", args.voice))
      .first();
    if (existing) {
      await ctx.storage.delete(args.storageId); // another download made it first
      return await ctx.storage.getUrl(existing.storageId);
    }
    await ctx.db.insert("device_audio", { ...args, createdAt: Date.now() });
    return await ctx.storage.getUrl(args.storageId);
  },
});

export async function buildDeviceBundle(ctx: ActionCtx): Promise<DeviceBundle> {
  const signs: SignSet = await ctx.runQuery(internal.signs.getSignSet, {});
  const voice = voiceKey();
  const texts = [...new Set(signs.map((s) => s.speak))];
  const cached = await ctx.runQuery(internal.deviceBundle.cachedClips, { texts, voice });

  let made = 0;
  const audio: DeviceBundle["audio"] = [];
  for (const { text, url } of cached) {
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
      const saved: string | null = await ctx.runMutation(internal.deviceBundle.saveClip, { text, voice, storageId });
      audio.push({ text, file, url: saved });
    } catch (e) {
      audio.push({ text, file, url: null, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) });
    }
  }

  const version = hash(
    JSON.stringify({ voice, signs, clips: audio.map((a) => [a.file, a.url !== null]) }),
  );
  return { version, signs, audio };
}
