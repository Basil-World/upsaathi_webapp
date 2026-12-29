import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { vScope } from "./access";
import { findClip, keepClip, voiceKey } from "./clips";
import { languageOf, reminderText } from "./language";
import { COMMON_PHRASES } from "./phrases";
import { MAX_PENDING_AGE_MS, synthesizeWav } from "./speaker";

// Makes speech before it is needed: the common phrases (phrases.ts) and every reminder.

const PER_RUN = 10;

async function makeFile(ctx: { storage: { store: (blob: Blob) => Promise<Id<"_storage">> } }, text: string) {
  return await ctx.storage.store(new Blob([await synthesizeWav(text)], { type: "audio/wav" }));
}

export const missing = internalQuery({
  args: {},
  handler: async (ctx) => {
    const out: string[] = [];
    for (const text of COMMON_PHRASES) if (!(await findClip(ctx, undefined, text))) out.push(text);
    return out;
  },
});

export const keep = internalMutation({
  args: { teddy: vScope, text: v.string(), voice: v.string(), storageId: v.id("_storage") },
  handler: async (ctx, args) => await ctx.storage.getUrl(await keepClip(ctx, args.teddy, args.text, args.voice, args.storageId)),
});

/** Run daily by crons.ts, and once after every deploy. Costs nothing when all clips are there. */
export const prepare = internalAction({
  args: {},
  returns: v.object({ made: v.number(), left: v.number() }),
  handler: async (ctx): Promise<{ made: number; left: number }> => {
    const texts: string[] = await ctx.runQuery(internal.speech.missing, {});
    let made = 0;
    for (const text of texts.slice(0, PER_RUN)) {
      try {
        await ctx.runMutation(internal.speech.keep, { text, voice: voiceKey(text), storageId: await makeFile(ctx, text) });
        made++;
      } catch (e) {
        // Most likely no key or no quota: the rest would fail too. The teddy still makes speech when asked.
        console.error(`Could not prepare speech: ${e instanceof Error ? e.message : e}`);
        return { made, left: texts.length - made };
      }
    }
    const left = texts.length - made;
    if (left > 0) await ctx.scheduler.runAfter(1000, internal.speech.prepare, {});
    return { made, left };
  },
});

// ─── reminders ───────────────────────────────────────────────────────────────

/** What the teddy will say for a reminder, and the speech for it if that was already made. */
export async function reminderSpeech(ctx: QueryCtx, reminder: Doc<"reminders">) {
  const text = reminderText(reminder, await languageOf(ctx, reminder.teddy));
  const { clip } = reminder;
  return { text, ready: clip?.text === text && clip.voice === voiceKey(text) ? clip.storageId : undefined };
}

export const reminderToMake = internalQuery({
  args: { reminderId: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder) return null;
    const { text, ready } = await reminderSpeech(ctx, reminder);
    return ready ? null : text;
  },
});

export const prepareReminder = internalAction({
  args: { reminderId: v.id("reminders") },
  handler: async (ctx, args) => {
    const text: string | null = await ctx.runQuery(internal.speech.reminderToMake, args);
    if (text === null) return;
    try {
      await ctx.runMutation(internal.speech.saveReminderClip, { ...args, clip: { text, voice: voiceKey(text), storageId: await makeFile(ctx, text) } });
    } catch (e) {
      // Not needed: the speech is then made when the reminder is due
      console.error(`Could not prepare a reminder: ${e instanceof Error ? e.message : e}`);
    }
  },
});

export const saveReminderClip = internalMutation({
  args: { reminderId: v.id("reminders"), clip: v.object({ text: v.string(), voice: v.string(), storageId: v.id("_storage") }) },
  handler: async (ctx, { reminderId, clip }) => {
    const reminder = await ctx.db.get(reminderId);
    // Deleted or changed while the speech was being made
    if (!reminder || (await reminderSpeech(ctx, reminder)).text !== clip.text) return void (await ctx.storage.delete(clip.storageId));
    if (reminder.clip) await ctx.scheduler.runAfter(MAX_PENDING_AGE_MS, internal.speech.deleteFile, { storageId: reminder.clip.storageId });
    await ctx.db.patch(reminderId, { clip });
  },
});

/** Scheduled a little late, because the teddy may still be fetching the file. */
export const deleteFile = internalMutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, args) => {
    if (await ctx.db.system.get(args.storageId)) await ctx.storage.delete(args.storageId);
  },
});
