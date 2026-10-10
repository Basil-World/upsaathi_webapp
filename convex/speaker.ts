import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";

// Speaker pipeline:
//   queueSpeech (mutation)  -> hardware_commands row, status 'generating'
//   speakerNode.deliver     -> Google TTS -> WAV in Convex storage -> status 'pending'
//                           -> MQTT publish {id, text, audio_url}  -> status 'sent'
//   ESP32                   -> plays WAV, POST /api/hardware-ack    -> ackedAt

export const MAX_SPEECH_CHARS = 500;

export async function queueSpeech(
  ctx: MutationCtx,
  args: { text: string; reminderId?: Id<"reminders">; test?: boolean },
): Promise<Id<"hardware_commands">> {
  const text = args.text.trim();
  if (!text) throw new Error("Nothing to say");
  if (text.length > MAX_SPEECH_CHARS) throw new Error(`Message is longer than ${MAX_SPEECH_CHARS} characters`);

  const id = await ctx.db.insert("hardware_commands", {
    action: "play_voice",
    payload: text,
    status: "generating",
    timestamp: Date.now(),
    reminderId: args.reminderId,
    test: args.test,
  });
  await ctx.scheduler.runAfter(0, internal.speakerNode.deliver, { id });
  return id;
}

export const getForDelivery = internalQuery({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.db.get(args.id);
    return command ? { payload: command.payload, action: command.action } : null;
  },
});

export const markAudioReady = internalMutation({
  args: { id: v.id("hardware_commands"), storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    if (!(await ctx.db.get(args.id))) throw new Error("Command was cancelled");
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) throw new Error("Stored WAV has no URL");
    await ctx.db.patch(args.id, { status: "pending", audioStorageId: args.storageId, audio_url: url });
    return url;
  },
});

export const markSent = internalMutation({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.id)) await ctx.db.patch(args.id, { status: "sent", sentAt: Date.now() });
  },
});

export const markFailed = internalMutation({
  args: { id: v.id("hardware_commands"), error: v.string() },
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.id)) await ctx.db.patch(args.id, { status: "failed", error: args.error.slice(0, 500) });
  },
});
