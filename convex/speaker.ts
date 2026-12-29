import { boostLoudness } from "./audio";
import { internalAction, internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { upsertHeartbeat } from "./heartbeats";
import { vScope, type Scope } from "./access";
import { findClip, keepClip, voiceKey } from "./clips";
import { isCommon } from "./phrases";

// Speaker pipeline (no broker — the teddy polls Convex over HTTPS):
//   queueSpeech (mutation) -> hardware_commands row, status 'generating'
//                             (speech made in advance goes straight to 'pending', see speech.ts)
//   deliver (action)       -> Google TTS -> WAV in Convex storage -> status 'pending'
//   GET /api/hardware-sync -> claimNext hands the oldest pending row to the teddy -> 'sent'
//   POST /api/hardware-ack -> teddy finished playing -> ackedAt
//
// Environment variables (Convex dashboard -> Settings -> Environment Variables):
//   GOOGLE_TTS_API_KEY   Google Cloud API key with the Text-to-Speech API enabled (required)
//   GOOGLE_TTS_LANGUAGE  e.g. en-IN (default), hi-IN, ml-IN
//   GOOGLE_TTS_VOICE     optional voice name, e.g. en-IN-Wavenet-D

export const MAX_SPEECH_CHARS = 500;
const SAMPLE_RATE = 16000; // 16 kHz mono 16-bit: small files, easy for the ESP32 I2S DAC
// A reminder the teddy couldn't fetch in time (offline, unplugged) is dropped
// rather than played late in a burst when it reconnects.
export const MAX_PENDING_AGE_MS = 15 * 60 * 1000;

export async function queueSpeech(
  ctx: MutationCtx,
  scope: Scope,
  // `keep`: this will be said again, so save it. `ready`: speech that was already made for this text.
  args: { text: string; reminderId?: Id<"reminders">; test?: boolean; keep?: boolean; ready?: Id<"_storage"> },
): Promise<Id<"hardware_commands">> {
  const text = args.text.trim();
  if (!text) throw new Error("Nothing to say");
  if (text.length > MAX_SPEECH_CHARS) throw new Error(`Message is longer than ${MAX_SPEECH_CHARS} characters`);

  const ready = args.ready ?? (await findClip(ctx, scope, text))?.storageId;
  const url = ready && (await ctx.storage.getUrl(ready));
  const id = await ctx.db.insert("hardware_commands", {
    teddy: scope,
    action: "play_voice",
    payload: text,
    status: url ? "pending" : "generating",
    audio_url: url ?? undefined, // no audioStorageId: the file is kept, so cleanup.ts must not delete it
    keep: args.keep || isCommon(text) || undefined,
    timestamp: Date.now(),
    reminderId: args.reminderId,
    test: args.test,
  });
  if (!url) await ctx.scheduler.runAfter(0, internal.speaker.deliver, { id });
  return id;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Convex env var ${name} is not set`);
  return value;
}

export async function synthesizeWav(text: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": requireEnv("GOOGLE_TTS_API_KEY"),
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: process.env.GOOGLE_TTS_LANGUAGE || "en-IN",
        ...(process.env.GOOGLE_TTS_VOICE ? { name: process.env.GOOGLE_TTS_VOICE } : {}),
      },
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: SAMPLE_RATE },
    }),
  });
  if (!res.ok) {
    throw new Error(`Google TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const { audioContent } = (await res.json()) as { audioContent?: string };
  if (!audioContent) throw new Error("Google TTS returned no audio");
  const audio = Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
  // LINEAR16 responses already carry a WAV header; wrap raw PCM just in case.
  const isWav = String.fromCharCode(...audio.subarray(0, 4)) === "RIFF";
  return boostLoudness(isWav ? audio : wrapPcmAsWav(audio));
}

function wrapPcmAsWav(pcm: Uint8Array): Uint8Array<ArrayBuffer> {
  const wav = new Uint8Array(44 + pcm.length);
  const view = new DataView(wav.buffer);
  const ascii = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  ascii(0, "RIFF");
  view.setUint32(4, 36 + pcm.length, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, pcm.length, true);
  wav.set(pcm, 44);
  return wav;
}

export const deliver = internalAction({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.runQuery(internal.speaker.getForDelivery, { id: args.id });
    if (!command) return;

    try {
      const wav = await synthesizeWav(command.payload);
      const storageId = await ctx.storage.store(new Blob([wav], { type: "audio/wav" }));
      await ctx.runMutation(internal.speaker.markAudioReady, { id: args.id, storageId });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`Speech generation failed for ${args.id}: ${error}`);
      await ctx.runMutation(internal.speaker.markFailed, { id: args.id, error });
    }
  },
});

export const getForDelivery = internalQuery({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.db.get(args.id);
    return command ? { payload: command.payload } : null;
  },
});

export const markAudioReady = internalMutation({
  args: { id: v.id("hardware_commands"), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    const command = await ctx.db.get(args.id);
    if (command?.keep) {
      const url = await ctx.storage.getUrl(await keepClip(ctx, command.teddy, command.payload, voiceKey(), args.storageId));
      if (command.status === "generating") await ctx.db.patch(args.id, url ? { status: "pending", audio_url: url } : { status: "failed", error: "Stored WAV has no URL" });
      return;
    }
    if (command?.status !== "generating") {
      await ctx.storage.delete(args.storageId); // cancelled while the speech was being made
      return;
    }
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) throw new Error("Stored WAV has no URL");
    await ctx.db.patch(args.id, { status: "pending", audioStorageId: args.storageId, audio_url: url });
  },
});

export const markFailed = internalMutation({
  args: { id: v.id("hardware_commands"), error: v.string() },
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.id)) await ctx.db.patch(args.id, { status: "failed", error: args.error.slice(0, 500) });
  },
});

// Called by GET /api/hardware-sync: records the heartbeat and hands out the
// oldest ready command in one transaction, so a command is delivered once.
export const claimNext = internalMutation({
  args: {
    teddy: vScope,
    deviceId: v.string(),
    rssi: v.optional(v.number()),
    firmware: v.optional(v.string()),
    uptimeMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await upsertHeartbeat(ctx, { ...args, source: "hardware-sync" });

    const now = Date.now();
    const pending = await ctx.db
      .query("hardware_commands")
      .withIndex("by_teddy_and_status", (q) => q.eq("teddy", args.teddy).eq("status", "pending"))
      .take(20);
    for (const command of pending) {
      if (now - command.timestamp > MAX_PENDING_AGE_MS) {
        await ctx.db.patch(command._id, { status: "expired", error: "Teddy did not check in within 15 minutes" });
        continue;
      }
      await ctx.db.patch(command._id, { status: "sent", sentAt: now });
      return {
        id: command._id,
        action: command.action,
        text: command.payload,
        audio_url: command.audio_url ?? null,
      };
    }
    return null;
  },
});
