import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";

// Camera photos and one-off speech files are only needed for a few minutes, so they are
// deleted after a day. The rows stay (sign history, spoken text), and so do taught
// examples: those are hand points in sign_samples, not photos. device_audio clips are
// reused by the board and never touched.
export const FILE_LIFETIME_MS = 24 * 60 * 60 * 1000;
const BATCH = 25;

// Run hourly by crons.ts; reschedules itself while there is a backlog.
export const deleteOldFiles = internalMutation({
  args: {},
  returns: v.object({ photos: v.number(), audio: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - FILE_LIFETIME_MS;

    const captures = await ctx.db
      .query("sign_captures")
      .withIndex("by_filesDeletedAt", (q) => q.eq("filesDeletedAt", undefined).lt("_creationTime", cutoff))
      .take(BATCH);
    let photos = 0;
    for (const capture of captures) {
      for (const frame of capture.frames) {
        // Skip files already removed by hand in the dashboard
        if (await ctx.db.system.get(frame.storageId)) {
          await ctx.storage.delete(frame.storageId);
          photos++;
        }
      }
      await ctx.db.patch(capture._id, { filesDeletedAt: now });
    }

    const commands = await ctx.db
      .query("hardware_commands")
      .withIndex("by_filesDeletedAt", (q) => q.eq("filesDeletedAt", undefined).lt("_creationTime", cutoff))
      .take(BATCH);
    let audio = 0;
    for (const command of commands) {
      if (command.audioStorageId && (await ctx.db.system.get(command.audioStorageId))) {
        await ctx.storage.delete(command.audioStorageId);
        audio++;
      }
      await ctx.db.patch(command._id, { filesDeletedAt: now, audioStorageId: undefined, audio_url: undefined });
    }

    if (captures.length === BATCH || commands.length === BATCH) {
      await ctx.scheduler.runAfter(0, internal.cleanup.deleteOldFiles, {});
    }
    return { photos, audio };
  },
});
