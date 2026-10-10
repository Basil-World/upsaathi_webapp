import { query, mutation, internalMutation } from "./_generated/server";
import { queueSpeech } from "./speaker";
import { v } from "convex/values";

export const ping = query({
  args: {},
  handler: async () => {
    return { serverTime: Date.now() };
  },
});

export const getSystemStatus = query({
  args: {},
  handler: async (ctx) => {
    const devices = await ctx.db.query("device_heartbeats").take(20);

    // Commands still waiting on TTS or MQTT
    const pending = [
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "generating")).take(50)),
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "pending")).take(50)),
    ];
    const oldestPending = pending.reduce<number | null>(
      (oldest, c) => (oldest === null || c.timestamp < oldest ? c.timestamp : oldest),
      null,
    );

    const unresolvedAlerts = await ctx.db
      .query("alerts")
      .filter((q) => q.eq(q.field("resolved"), false))
      .take(100);

    const latestAlert = await ctx.db.query("alerts").order("desc").first();

    return {
      devices,
      pendingCommandCount: pending.length,
      oldestPendingTimestamp: oldestPending,
      unresolvedAlertCount: unresolvedAlerts.length,
      latestAlert: latestAlert
        ? {
            _id: latestAlert._id,
            type: latestAlert.type,
            message: latestAlert.message,
            timestamp: latestAlert.timestamp,
          }
        : null,
    };
  },
});

export const sendTestSound = mutation({
  args: { payload: v.optional(v.string()) },
  handler: async (ctx, args) => {
    return await queueSpeech(ctx, {
      text: args.payload?.trim() || "Hello! This is a Upsaathi speaker test.",
      test: true,
    });
  },
});

export const getCommand = query({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.db.get(args.id);
    if (!command) return null;
    return {
      status: command.status,
      payload: command.payload,
      error: command.error ?? null,
      audioUrl: command.audio_url ?? null,
      timestamp: command.timestamp,
      sentAt: command.sentAt ?? null,
      ackedAt: command.ackedAt ?? null,
    };
  },
});

// Drops test commands still waiting on TTS, so they don't play mid-demo.
export const cancelPendingTestCommands = mutation({
  args: {},
  handler: async (ctx) => {
    const pending = (
      await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "generating")).take(100)
    ).filter((c) => c.test);
    for (const command of pending) {
      await ctx.db.delete(command._id);
    }
    return pending.length;
  },
});

export const recordHeartbeat = internalMutation({
  args: {
    deviceId: v.string(),
    source: v.string(),
    rssi: v.optional(v.number()),
    firmware: v.optional(v.string()),
    uptimeMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("device_heartbeats")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
      .unique();
    const fields = { ...args, lastSeen: Date.now() };
    if (existing) {
      await ctx.db.patch(existing._id, fields);
    } else {
      await ctx.db.insert("device_heartbeats", fields);
    }
  },
});

export const ackCommand = internalMutation({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    const id = ctx.db.normalizeId("hardware_commands", args.id);
    if (!id) return false;
    const command = await ctx.db.get(id);
    if (!command) return false;
    await ctx.db.patch(id, { ackedAt: Date.now() });
    return true;
  },
});
