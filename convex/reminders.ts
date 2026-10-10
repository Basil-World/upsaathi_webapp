import { query, mutation, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { queueSpeech } from "./speaker";

const DAY_MS = 24 * 60 * 60 * 1000;

export const getReminders = query({
  args: { type: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const reminders = await ctx.db.query("reminders").order("desc").take(200);
    return args.type ? reminders.filter((r) => r.type === args.type) : reminders;
  },
});

export const addReminder = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    time: v.string(),
    date: v.string(),
    type: v.string(),
    icon: v.string(),
    // Computed in the browser from the picked date + time in the caregiver's timezone
    fireAt: v.number(),
    repeatDaily: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const title = args.title.trim();
    if (!title) throw new Error("Reminder needs a title");

    let fireAt = args.fireAt;
    const now = Date.now();
    if (fireAt <= now) {
      if (!args.repeatDaily) throw new Error("That date and time has already passed");
      fireAt += Math.ceil((now - fireAt) / DAY_MS) * DAY_MS;
    }

    const reminderId = await ctx.db.insert("reminders", { ...args, title, fireAt, isActive: true });
    const scheduledJobId = await ctx.scheduler.runAt(fireAt, internal.reminders.fire, { reminderId });
    await ctx.db.patch(reminderId, { scheduledJobId });
    return reminderId;
  },
});

export const deleteReminder = mutation({
  args: { id: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.id);
    if (!reminder) return;
    if (reminder.scheduledJobId) await ctx.scheduler.cancel(reminder.scheduledJobId);
    await ctx.db.delete(args.id);
  },
});

// Runs on Convex's scheduler at reminder.fireAt — works with no browser open.
export const fire = internalMutation({
  args: { reminderId: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder || !reminder.isActive || reminder.fireAt === undefined) return;

    const message = `It is ${reminder.time}, time for ${reminder.title}`;
    await ctx.db.insert("alerts", {
      type: "reminder",
      message,
      timestamp: Date.now(),
      resolved: false,
    });
    await queueSpeech(ctx, { text: message, reminderId: reminder._id });

    if (reminder.repeatDaily) {
      const fireAt = reminder.fireAt + DAY_MS;
      const scheduledJobId = await ctx.scheduler.runAt(fireAt, internal.reminders.fire, { reminderId: reminder._id });
      await ctx.db.patch(reminder._id, { fireAt, scheduledJobId, lastFiredAt: Date.now() });
    } else {
      await ctx.db.patch(reminder._id, { isActive: false, scheduledJobId: undefined, lastFiredAt: Date.now() });
    }
  },
});
