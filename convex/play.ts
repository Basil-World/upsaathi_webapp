import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const MAX_RECORDS = 1500;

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
