import { internalMutation, mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";

// A cry detected within this long of the previous one belongs to the same
// episode: it bumps the existing alert's count instead of creating a new alert.
const CRY_EPISODE_GAP_MS = 2 * 60 * 1000;

const withoutTests = (alerts: Doc<"alerts">[]) => alerts.filter((a) => !a.test);

// Unresolved alerts, newest first (cry, fall and reminder).
export const getAlerts = query({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_resolved", (q) => q.eq("resolved", false))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

export const getCryHistory = query({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_type", (q) => q.eq("type", "cry_detection"))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

export const getFallHistory = query({
  args: {},
  handler: async (ctx) => {
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_type", (q) => q.eq("type", "fall_detection"))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

// Called by POST /api/cry-detected.
export const recordCry = internalMutation({
  args: {
    message: v.string(),
    confidence: v.optional(v.number()),
    test: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    if (!args.test) {
      // Newest open real episode; skip /status test alerts so they never split an episode
      const recentOpen = await ctx.db
        .query("alerts")
        .withIndex("by_type_and_resolved", (q) => q.eq("type", "cry_detection").eq("resolved", false))
        .order("desc")
        .take(10);
      const open = recentOpen.find((a) => !a.test);
      if (open && now - (open.lastDetectedAt ?? open.timestamp) < CRY_EPISODE_GAP_MS) {
        await ctx.db.patch(open._id, {
          count: (open.count ?? 1) + 1,
          lastDetectedAt: now,
          confidence:
            args.confidence === undefined ? open.confidence : Math.max(open.confidence ?? 0, args.confidence),
        });
        return { id: open._id, merged: true };
      }
    }
    const id = await ctx.db.insert("alerts", {
      type: "cry_detection",
      message: args.message,
      timestamp: now,
      lastDetectedAt: now,
      count: 1,
      confidence: args.confidence,
      resolved: false,
      test: args.test,
    });
    return { id, merged: false };
  },
});

// Called by POST /api/fall-detected.
export const recordAlert = internalMutation({
  args: {
    type: v.string(),
    message: v.string(),
    accelDeviation: v.optional(v.number()),
    gyroMagnitude: v.optional(v.number()),
    freefallDetected: v.optional(v.boolean()),
    test: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("alerts", { ...args, timestamp: Date.now(), resolved: false });
  },
});

export const resolveAlert = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { resolved: true, resolvedAt: Date.now() });
  },
});

// "I've checked on the baby": resolves every open alert of one type in a
// single transaction, so the page can't race against half-resolved alerts.
export const resolveAllOfType = mutation({
  args: { type: v.string() },
  handler: async (ctx, args) => {
    const open = await ctx.db
      .query("alerts")
      .withIndex("by_type_and_resolved", (q) => q.eq("type", args.type).eq("resolved", false))
      .take(500);
    const now = Date.now();
    for (const alert of open) {
      await ctx.db.patch(alert._id, { resolved: true, resolvedAt: now });
    }
    return open.length;
  },
});
