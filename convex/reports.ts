import { query, type QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { TEDDY_DEVICE_ID } from "./heartbeats";

const MAX_ALERTS = 1000; // per type; one cry is at most one alert per 5 minutes
const MAX_HOURS = 24 * 32;

const alertsSince = async (ctx: QueryCtx, type: "cry_detection" | "fall_detection", since: number) =>
  (
    await ctx.db
      .query("alerts")
      .withIndex("by_type", (q) => q.eq("type", type).gte("_creationTime", since))
      .order("desc")
      .take(MAX_ALERTS)
  ).filter((a) => !a.test);

/**
 * When the child cried and fell since a moment, newest first. The app counts them per day,
 * because only the phone knows the caregiver's time zone.
 */
export const detections = query({
  args: { since: v.number() },
  handler: async (ctx, { since }) => {
    const cries = await alertsSince(ctx, "cry_detection", since);
    const falls = await alertsSince(ctx, "fall_detection", since);
    // The hours the teddy was connected: without them "no cries" could also mean "teddy was off"
    const online = await ctx.db
      .query("teddy_online_hours")
      .withIndex("by_deviceId_and_hour", (q) => q.eq("deviceId", TEDDY_DEVICE_ID).gte("hour", since))
      .take(MAX_HOURS);
    const first = await ctx.db
      .query("teddy_online_hours")
      .withIndex("by_deviceId_and_hour", (q) => q.eq("deviceId", TEDDY_DEVICE_ID))
      .first();
    return {
      cries: cries.map((a) => a.timestamp),
      falls: falls.map((a) => ({ id: a._id, at: a.timestamp, checked: a.resolved })),
      onlineHours: online.map((h) => h.hour),
      trackedFrom: first?.hour ?? null,
    };
  },
});
