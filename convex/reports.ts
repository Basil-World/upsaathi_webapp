import { query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";
import { outcomeOf } from "./alertRules";
import { TEDDY_DEVICE_ID } from "./teddyId";
import { requireScope, type Scope } from "./access";

// The longest report covers 12 weeks and the 12 before it
const MAX_ALERTS = 4000; // per type
const MAX_HOURS = 24 * 7 * 25;

const alertsSince = async (ctx: QueryCtx, scope: Scope, type: "cry_detection" | "fall_detection", since: number) =>
  (
    await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope).eq("type", type).gte("_creationTime", since))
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
    const scope = await requireScope(ctx);
    const allCries = await alertsSince(ctx, scope, "cry_detection", since);
    const allFalls = await alertsSince(ctx, scope, "fall_detection", since);
    // False alarms and dropped teddies are listed apart, so they never look like something that happened
    const happened = (a: Doc<"alerts">) => outcomeOf(a.type, a.outcome)?.counts !== false;
    const cries = allCries.filter(happened);
    const falls = allFalls.filter(happened);
    const reminders = await ctx.db
      .query("alerts")
      .withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope).eq("type", "reminder").gte("_creationTime", since))
      .order("desc")
      .take(MAX_ALERTS);
    // The hours the teddy was connected: without them "no cries" could also mean "teddy was off"
    const online = await ctx.db
      .query("teddy_online_hours")
      .withIndex("by_teddy_and_deviceId_and_hour", (q) => q.eq("teddy", scope).eq("deviceId", TEDDY_DEVICE_ID).gte("hour", since))
      .take(MAX_HOURS);
    const first = await ctx.db
      .query("teddy_online_hours")
      .withIndex("by_teddy_and_deviceId_and_hour", (q) => q.eq("teddy", scope).eq("deviceId", TEDDY_DEVICE_ID))
      .first();
    // Who said a medicine was given. Empty for people who have left the family.
    const names = new Map<string, string>();
    for (const id of new Set(reminders.flatMap((a) => (a.medicine !== undefined && a.outcomeBy ? [a.outcomeBy] : [])))) {
      const user = await ctx.db.get(id);
      if (user) names.set(id, user.name);
    }
    return {
      cries: cries.map((a) => a.timestamp),
      falls: falls.map((a) => ({ id: a._id, at: a.timestamp, checked: a.resolved, outcome: a.outcome, note: a.note })),
      reasons: cries.flatMap((a) => (a.outcome ? [{ at: a.timestamp, outcome: a.outcome, note: a.note }] : [])),
      falseAlarms: [...allCries, ...allFalls].filter((a) => !happened(a)).map((a) => ({ at: a.timestamp, type: a.type })),
      medicine: reminders.flatMap((a) =>
        a.medicine === undefined ? [] : [{ id: a._id, at: a.timestamp, name: a.medicine, outcome: a.outcome, answeredAt: a.outcomeAt, answeredBy: a.outcomeBy && names.get(a.outcomeBy) }],
      ),
      onlineHours: online.map((h) => h.hour),
      trackedFrom: first?.hour ?? null,
    };
  },
});
