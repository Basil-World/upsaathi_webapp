import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import type { Scope } from "./access";
import { isCommon } from "./phrases";

// Speech that is kept and used again. Common phrases are shared by every family (device_audio);
// what a family wrote itself stays with that family (family_audio).

/** The language and voice a clip is made with. A new voice means new clips. */
export const voiceKey = () => `${process.env.GOOGLE_TTS_LANGUAGE || "en-IN"}|${process.env.GOOGLE_TTS_VOICE || ""}`;

export async function findClip(ctx: QueryCtx, scope: Scope, text: string, voice = voiceKey()) {
  if (isCommon(text)) {
    return await ctx.db.query("device_audio").withIndex("by_text_and_voice", (q) => q.eq("text", text).eq("voice", voice)).first();
  }
  return await ctx.db
    .query("family_audio")
    .withIndex("by_teddy_and_text_and_voice", (q) => q.eq("teddy", scope).eq("text", text).eq("voice", voice))
    .first();
}

/** Keeps a new clip. If the same one was made meanwhile, that one is used and this file is deleted. */
export async function keepClip(ctx: MutationCtx, scope: Scope, text: string, voice: string, storageId: Id<"_storage">) {
  const existing = await findClip(ctx, scope, text, voice);
  if (existing) {
    if (existing.storageId !== storageId) await ctx.storage.delete(storageId);
    return existing.storageId;
  }
  if (isCommon(text)) await ctx.db.insert("device_audio", { text, voice, storageId, createdAt: Date.now() });
  else await ctx.db.insert("family_audio", { teddy: scope, text, voice, storageId });
  return storageId;
}
