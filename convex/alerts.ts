import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { outcomeOf, repeatWindowMs } from "./alertRules";
import { notifyPhones } from "./push";
import { currentUser, getOwn, requireScope, vScope, type Scope } from "./access";

const withoutTests = (alerts: Doc<"alerts">[]) => alerts.filter((a) => !a.test);

// Unresolved alerts, newest first (cry, fall and reminder).
export const getAlerts = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_resolved", (q) => q.eq("teddy", scope).eq("resolved", false))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

export const getCryHistory = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope).eq("type", "cry_detection"))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

export const getFallHistory = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const alerts = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope).eq("type", "fall_detection"))
      .order("desc")
      .take(60);
    return withoutTests(alerts).slice(0, 50);
  },
});

type Detection = Pick<Doc<"alerts">, "message" | "confidence" | "accelDeviation" | "gyroMagnitude" | "freefallDetected" | "test">;

const highest = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));

// One cry or fall is one alert. A repeat soon after updates the existing alert instead of
// alarming again, also when the caregiver has just checked it. That quiet time is counted
// from the moment they checked, so crying or falling that goes on does alarm again.
async function recordDetection(ctx: MutationCtx, scope: Scope, type: "cry_detection" | "fall_detection", detection: Detection) {
  const now = Date.now();
  if (!detection.test) {
    const recent = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope).eq("type", type))
      .order("desc")
      .take(10);
    const last = recent.find((a) => !a.test); // test alerts never split an event
    const quietFrom = last && (last.resolved ? last.resolvedAt : last.lastDetectedAt);
    if (last && now - (quietFrom ?? last.timestamp) < repeatWindowMs(type)) {
      await ctx.db.patch(last._id, {
        count: (last.count ?? 1) + 1,
        lastDetectedAt: now,
        confidence: highest(last.confidence, detection.confidence),
        accelDeviation: highest(last.accelDeviation, detection.accelDeviation),
        gyroMagnitude: highest(last.gyroMagnitude, detection.gyroMagnitude),
        freefallDetected: last.freefallDetected || detection.freefallDetected,
      });
      return { id: last._id, merged: true };
    }
  }
  const id = await ctx.db.insert("alerts", { teddy: scope, type, ...detection, timestamp: now, lastDetectedAt: now, count: 1, resolved: false });
  if (!detection.test) {
    await notifyPhones(ctx, scope, type, now);
    if (type === "fall_detection") await ctx.scheduler.runAfter(FALL_REPEAT_MS[0], internal.alerts.repeatFall, { id, attempt: 0 });
  }
  return { id, merged: false };
}

// A fall nobody has checked is sent to the phones again, 2 and then 5 minutes later
const FALL_REPEAT_MS = [2 * 60 * 1000, 5 * 60 * 1000];

export const repeatFall = internalMutation({
  args: { id: v.id("alerts"), attempt: v.number() },
  handler: async (ctx, { id, attempt }) => {
    const alert = await ctx.db.get(id);
    if (!alert || alert.resolved) return;
    await notifyPhones(ctx, alert.teddy, "fall_unanswered", alert.timestamp);
    const next = FALL_REPEAT_MS[attempt + 1];
    if (next !== undefined) await ctx.scheduler.runAfter(next, internal.alerts.repeatFall, { id, attempt: attempt + 1 });
  },
});

// Called by POST /api/cry-detected.
export const recordCry = internalMutation({
  args: {
    teddy: vScope,
    message: v.string(),
    confidence: v.optional(v.number()),
    test: v.optional(v.boolean()),
  },
  handler: async (ctx, { teddy, ...args }) => await recordDetection(ctx, teddy, "cry_detection", args),
});

// Called by POST /api/fall-detected.
export const recordFall = internalMutation({
  args: {
    teddy: vScope,
    message: v.string(),
    accelDeviation: v.optional(v.number()),
    gyroMagnitude: v.optional(v.number()),
    freefallDetected: v.optional(v.boolean()),
    test: v.optional(v.boolean()),
  },
  handler: async (ctx, { teddy, ...args }) => await recordDetection(ctx, teddy, "fall_detection", args),
});

export const resolveAlert = mutation({
  args: { id: v.id("alerts") },
  handler: async (ctx, args) => {
    if (!(await getOwn(ctx, await requireScope(ctx), args.id))) throw new Error("That alert no longer exists");
    await ctx.db.patch(args.id, { resolved: true, resolvedAt: Date.now() });
  },
});

const MAX_NOTE_CHARS = 200;

/** The caregiver's answer to "What happened?". Also marks the alert as checked. */
export const setOutcome = mutation({
  args: { id: v.id("alerts"), outcome: v.string(), note: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const alert = await getOwn(ctx, await requireScope(ctx), args.id);
    if (!alert) throw new Error("That alert no longer exists");
    if (!outcomeOf(alert.type, args.outcome)) throw new Error("Unknown answer");
    if (alert.type === "reminder" && alert.medicine === undefined) throw new Error("Only medicine reminders are answered");
    const note = args.note?.trim() || undefined;
    if (note && note.length > MAX_NOTE_CHARS) throw new Error(`Keep the note under ${MAX_NOTE_CHARS} characters`);
    const outcomeBy = (await currentUser(ctx))?._id;
    await ctx.db.patch(args.id, { outcome: args.outcome, outcomeAt: Date.now(), outcomeBy, note, resolved: true, resolvedAt: alert.resolvedAt ?? Date.now() });
  },
});

// "I've checked on my child": resolves every open alert of one type in a
// single transaction, so the page can't race against half-resolved alerts.
export const resolveAllOfType = mutation({
  args: { type: v.string() },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const open = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type_and_resolved", (q) => q.eq("teddy", scope).eq("type", args.type).eq("resolved", false))
      .take(500);
    const now = Date.now();
    // Medicine is never cleared along with the rest: someone has to say if it was given
    const cleared = open.filter((a) => a.medicine === undefined);
    for (const alert of cleared) {
      await ctx.db.patch(alert._id, { resolved: true, resolvedAt: now });
    }
    return cleared.length;
  },
});
