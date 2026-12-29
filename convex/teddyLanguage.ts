import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { requireScope } from "./access";
import { languageOf, vLanguage } from "./language";
import { MAX_ACTIVE } from "./reminders";

// The language one family's teddy speaks. Each phone keeps its own language for the app itself.

export const get = query({
  args: {},
  returns: vLanguage,
  handler: async (ctx) => await languageOf(ctx, await requireScope(ctx)),
});

export const set = mutation({
  args: { language: vLanguage },
  returns: v.null(),
  handler: async (ctx, { language }) => {
    const scope = await requireScope(ctx);
    if ((await languageOf(ctx, scope)) === language) return null;
    const settings = await ctx.db.query("teddy_settings").withIndex("by_teddy", (q) => q.eq("teddy", scope)).first();
    if (settings) await ctx.db.patch(settings._id, { language });
    else await ctx.db.insert("teddy_settings", { teddy: scope, language });
    // The reminders' speech was made in the other language
    const reminders = await ctx.db.query("reminders").withIndex("by_teddy_and_isActive", (q) => q.eq("teddy", scope).eq("isActive", true)).take(MAX_ACTIVE);
    for (const { _id } of reminders) await ctx.scheduler.runAfter(0, internal.speech.prepareReminder, { reminderId: _id });
    return null;
  },
});
