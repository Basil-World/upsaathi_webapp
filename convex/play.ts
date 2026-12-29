import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const MAX_RECORDS = 1500;
export const MAX_SAVED = 300; // in 10 minutes, far more than a child can play

/** Saves one finished move, practised word or story. */
export const record = mutation({
  args: {
    game: v.union(v.literal("move"), v.literal("speech"), v.literal("story")),
    item: v.string(),
    result: v.union(v.literal("done"), v.literal("tried"), v.literal("skipped")),
    level: v.optional(v.number()),
    amount: v.optional(v.number()),
    easier: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!args.item || args.item.length > 60) throw new Error("Unknown item");
    const recent = await ctx.db
      .query("play_records")
      .withIndex("by_creation_time", (q) => q.gt("_creationTime", Date.now() - 10 * 60 * 1000))
      .take(MAX_SAVED);
    if (recent.length >= MAX_SAVED) throw new Error("Too many results at once. Try again in a few minutes.");
    await ctx.db.insert("play_records", args);
  },
});

/** What was played since a moment, newest first. */
export const recent = query({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const rows = await ctx.db
      .query("play_records")
      .withIndex("by_creation_time", (q) => q.gte("_creationTime", since))
      .order("desc")
      .take(MAX_RECORDS);
    return rows.map(({ _creationTime, _id, ...row }) => ({ ...row, id: _id, at: _creationTime }));
  },
});
