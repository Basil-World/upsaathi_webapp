import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getPendingCommands = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("hardware_commands")
      .filter((q) => q.eq(q.field("status"), "pending"))
      .collect();
  },
});

export const markCommandSent = mutation({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { status: "sent", sentAt: Date.now() });
  },
});
