import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireScope } from "./access";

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
    const scope = await requireScope(ctx);
    if (!args.item || args.item.length > 60) throw new Error("Unknown item");
    const recent = await ctx.db
      .query("play_records")
      .withIndex("by_teddy", (q) => q.eq("teddy", scope).gt("_creationTime", Date.now() - 10 * 60 * 1000))
      .take(MAX_SAVED);
    if (recent.length >= MAX_SAVED) throw new Error("Too many results at once. Try again in a few minutes.");
    await ctx.db.insert("play_records", { teddy: scope, ...args });
  },
});

/** What was played since a moment, newest first. */
export const recent = query({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const scope = await requireScope(ctx);
    const rows = await ctx.db
      .query("play_records")
      .withIndex("by_teddy", (q) => q.eq("teddy", scope).gte("_creationTime", since))
      .order("desc")
      .take(MAX_RECORDS);
    return rows.map((r) => ({ id: r._id, at: r._creationTime, game: r.game, item: r.item, result: r.result, level: r.level, amount: r.amount, easier: r.easier }));
  },
});
