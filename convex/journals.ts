import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getJournals = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("journals").order("desc").collect();
  },
});

export const addJournal = mutation({
  args: {
    title: v.string(),
    content: v.string(),
    mood: v.string(),
    tags: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    const journalId = await ctx.db.insert("journals", {
      ...args,
      timestamp: Date.now(),
    });
    return journalId;
  },
});
