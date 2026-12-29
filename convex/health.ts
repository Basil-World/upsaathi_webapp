import { action, query, mutation, internalMutation } from "./_generated/server";
import { queueSpeech } from "./speaker";
import { upsertHeartbeat } from "./heartbeats";
import { TEDDY_DEVICE_ID } from "./teddyId";
import { notifyPhones } from "./push";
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

    // Commands still being generated or waiting for the teddy to fetch them
    const pending = [
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "generating")).take(50)),
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "pending")).take(50)),
    ];
    const oldestPending = pending.reduce<number | null>(
      (oldest, c) => (oldest === null || c.timestamp < oldest ? c.timestamp : oldest),
      null,
    );

    const unresolvedAlerts = (
      await ctx.db.query("alerts").withIndex("by_resolved", (q) => q.eq("resolved", false)).take(100)
    ).filter((a) => !a.test);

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

// Longer than a Wi-Fi hiccup or a restart, so phones are only told about a real outage
export const OFFLINE_AFTER_MS = 10 * 60 * 1000;

// Run every few minutes by crons.ts: tells the phones once when the teddy stops checking in.
// heartbeats.ts tells them when it is back.
export const checkTeddy = internalMutation({
  args: {},
  handler: async (ctx) => {
    const teddy = await ctx.db
      .query("device_heartbeats")
      .withIndex("by_deviceId", (q) => q.eq("deviceId", TEDDY_DEVICE_ID))
      .unique();
    const now = Date.now();
    if (!teddy || teddy.offlineNotifiedAt !== undefined || now - teddy.lastSeen < OFFLINE_AFTER_MS) return;
    await ctx.db.patch(teddy._id, { offlineNotifiedAt: now });
    await notifyPhones(ctx, "teddy_offline", teddy.lastSeen);
  },
});

const MAX_TEST_SOUNDS = 10; // each one costs a speech request and is played to the child
const TEST_SOUNDS_MS = 10 * 60 * 1000;

export const sendTestSound = mutation({
  args: { payload: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const since = Date.now() - TEST_SOUNDS_MS;
    const recent = await ctx.db.query("hardware_commands").order("desc").take(50);
    if (recent.filter((c) => c.test && c.timestamp > since).length >= MAX_TEST_SOUNDS) {
      throw new Error("Too many test sounds. Try again in a few minutes.");
    }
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

// Drops test commands the teddy hasn't fetched yet, so they don't play mid-demo.
export const cancelPendingTestCommands = mutation({
  args: {},
  handler: async (ctx) => {
    const pending = [
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "generating")).take(50)),
      ...(await ctx.db.query("hardware_commands").withIndex("by_status", (q) => q.eq("status", "pending")).take(50)),
    ].filter((c) => c.test);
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
    await upsertHeartbeat(ctx, args);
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

// Devices page: sends a test alert through the same HTTP endpoint the teddy's sensors
// use (/api/cry-detected or /api/fall-detected). "[STATUS TEST]" alerts are hidden
// from the app. Runs server-side so the browser's CORS rules don't apply.
export const testSensorEndpoint = action({
  args: { kind: v.union(v.literal("cry"), v.literal("fall")) },
  handler: async (_ctx, args): Promise<{ ok: boolean; detail: string }> => {
    const site = process.env.CONVEX_SITE_URL;
    if (!site) return { ok: false, detail: "CONVEX_SITE_URL is not available" };
    const started = Date.now();
    try {
      const res = await fetch(`${site}/api/${args.kind}-detected`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: `[STATUS TEST] Devices page ${args.kind} test`, confidence: 0.99 }),
        signal: AbortSignal.timeout(15_000),
      });
      const ms = Date.now() - started;
      return res.ok
        ? { ok: true, detail: `The ${args.kind} alert endpoint accepted a test alert (${ms} ms). It's hidden from the app.` }
        : { ok: false, detail: `The ${args.kind} endpoint answered HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, detail: `Could not reach the ${args.kind} endpoint: ${e instanceof Error ? e.message : String(e)}` };
    }
  },
});
