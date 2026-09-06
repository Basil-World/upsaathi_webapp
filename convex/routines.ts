import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getRoutines = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("routines").collect();
  },
});

export const addRoutine = mutation({
  args: {
    title: v.string(),
    time: v.string(),
    icon: v.optional(v.string()),
    iconBg: v.optional(v.string()),
    iconColor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("routines", {
      title: args.title,
      streak: "Streak 0 days",
      time: args.time,
      icon: args.icon || "Activity",
      iconBg: args.iconBg || "#fae5f2",
      iconColor: args.iconColor || "#e080c5",
      completed: false,
    });
  },
});

export const toggleRoutine = mutation({
  args: { id: v.id("routines") },
  handler: async (ctx, args) => {
    const routine = await ctx.db.get(args.id);
    if (!routine) return;
    return await ctx.db.patch(args.id, {
      completed: !routine.completed,
    });
  },
});
