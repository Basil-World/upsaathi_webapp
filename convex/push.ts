import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, type Infer } from "convex/values";

// Phone notifications (Web Push) for cries, falls, missed reminders and an offline teddy, delivered with the app closed.
// This file keeps the list of phones; pushNode.ts does the sending.

const MAX_PHONES = 50;

// Anyone can call subscribe, and the backend later sends requests to the address given,
// so only the browsers' own push services are accepted.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Android
  /\.push\.apple\.com$/, // iPhone, Safari
  /\.push\.services\.mozilla\.com$/, // Firefox
  /\.notify\.windows\.com$/, // Edge
];

export function isPushEndpoint(endpoint: string) {
  if (endpoint.length > 2000) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && url.port === "" && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

/** Is this phone registered for notifications? */
export const isSubscribed = query({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("push_subscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .first();
    return row !== null;
  },
});

export const subscribe = mutation({
  args: { endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  handler: async (ctx, args) => {
    if (!isPushEndpoint(args.endpoint) || args.p256dh.length > 200 || args.auth.length > 100) {
      throw new Error("This browser's notification service isn't supported");
    }
    const existing = await ctx.db
      .query("push_subscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", args.endpoint))
      .first();
    if (existing) {
      if (existing.p256dh !== args.p256dh || existing.auth !== args.auth) {
        await ctx.db.patch(existing._id, { p256dh: args.p256dh, auth: args.auth });
      }
      return;
    }
    if ((await ctx.db.query("push_subscriptions").take(MAX_PHONES)).length >= MAX_PHONES) {
      throw new Error("Too many phones have notifications turned on");
    }
    await ctx.db.insert("push_subscriptions", { ...args, createdAt: Date.now() });
  },
});

export const unsubscribe = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => await remove(ctx, args.endpoint),
});

/** Sends a sample notification to one phone only. */
export const sendTest = mutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => {
    await ctx.scheduler.runAfter(0, internal.pushNode.send, {
      kind: "test",
      timestamp: Date.now(),
      endpoint: args.endpoint,
    });
  },
});

export const pushKind = v.union(
  v.literal("cry_detection"),
  v.literal("fall_detection"),
  v.literal("fall_unanswered"), // the same fall again: nobody has checked yet
  v.literal("teddy_offline"),
  v.literal("teddy_online"),
  v.literal("reminder_missed"),
  v.literal("test"),
);

/** Tells every phone. `detail` is shown after the message, e.g. which reminder was missed. */
export async function notifyPhones(ctx: MutationCtx, kind: Exclude<Infer<typeof pushKind>, "test">, timestamp: number, detail?: string) {
  if ((await ctx.db.query("push_subscriptions").first()) === null) return;
  await ctx.scheduler.runAfter(0, internal.pushNode.send, { kind, timestamp, detail });
}

// ── used by pushNode.ts ──

export const getKeys = internalQuery({
  args: {},
  handler: async (ctx) => await ctx.db.query("push_keys").first(),
});

// Two phones may turn notifications on at the same moment: the first keys saved win
export const saveKeys = internalMutation({
  args: { publicKey: v.string(), privateKey: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("push_keys").first();
    if (existing) return existing.publicKey;
    await ctx.db.insert("push_keys", args);
    return args.publicKey;
  },
});

export const listPhones = internalQuery({
  args: { endpoint: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const { endpoint } = args;
    if (endpoint === undefined) return await ctx.db.query("push_subscriptions").take(MAX_PHONES);
    return await ctx.db
      .query("push_subscriptions")
      .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
      .take(1);
  },
});

export const removePhone = internalMutation({
  args: { endpoint: v.string() },
  handler: async (ctx, args) => await remove(ctx, args.endpoint),
});

async function remove(ctx: MutationCtx, endpoint: string) {
  const row = await ctx.db
    .query("push_subscriptions")
    .withIndex("by_endpoint", (q) => q.eq("endpoint", endpoint))
    .first();
  if (row) await ctx.db.delete(row._id);
}
