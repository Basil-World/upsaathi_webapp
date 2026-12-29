import { internalMutation, query } from "./_generated/server";
import { v } from "convex/values";
import { requireScope, vScope } from "./access";

// Teddy GPS. One row per device holding only the latest position: this is a child's
// location, so no history is kept.

// Called by POST /api/location. Without lat/lng it means "GPS is running but has no
// satellite fix": the last known position stays, with its own time (fixAt).
export const recordLocation = internalMutation({
  args: {
    teddy: vScope,
    deviceId: v.string(),
    position: v.optional(
      v.object({
        lat: v.number(),
        lng: v.number(),
        accuracyM: v.optional(v.number()),
        speedKmh: v.optional(v.number()),
      }),
    ),
    satellites: v.optional(v.number()),
  },
  handler: async (ctx, { teddy, deviceId, position, satellites }) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("device_locations")
      .withIndex("by_teddy_and_deviceId", (q) => q.eq("teddy", teddy).eq("deviceId", deviceId))
      .unique();
    const fields = {
      teddy,
      deviceId,
      lastSeen: now,
      hasFix: position !== undefined,
      satellites,
      ...(position ? { position, fixAt: now } : {}),
    };
    if (existing) await ctx.db.patch(existing._id, fields);
    else await ctx.db.insert("device_locations", fields);
  },
});

// The teddy that reported most recently, or null if no GPS has ever reported.
export const getLatest = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    return await ctx.db.query("device_locations").withIndex("by_teddy_and_lastSeen", (q) => q.eq("teddy", scope)).order("desc").first();
  },
});
