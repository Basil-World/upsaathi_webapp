import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const getAlerts = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("alerts")
      .filter((q) => q.eq(q.field("resolved"), false))
      .order("desc")
      .collect();
  },
});

export const getCryHistory = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("alerts")
      .filter((q) => q.eq(q.field("type"), "cry_detection"))
      .order("desc")
      .take(50); // get last 50
  },
});

export const getFallHistory = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("alerts")
      .filter((q) => q.eq(q.field("type"), "fall_detection"))
      .order("desc")
      .take(50);
  },
});

export const addAlert = mutation({
  args: {
    type: v.string(),
    message: v.string(),
    accelDeviation: v.optional(v.number()),
    gyroMagnitude: v.optional(v.number()),
    freefallDetected: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("alerts", {
      type: args.type,
      message: args.message,
      timestamp: Date.now(),
      resolved: false,
      accelDeviation: args.accelDeviation,
      gyroMagnitude: args.gyroMagnitude,
      freefallDetected: args.freefallDetected,
    });
  },
});

export const resolveAlert = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { resolved: true });
  },
});

export const clearAllAlerts = mutation({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db.query("alerts").collect();
    for (const alert of alerts) {
      await ctx.db.delete(alert._id);
    }
  },
});
