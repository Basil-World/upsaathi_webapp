import { query, mutation, internalMutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { isMedicine } from "./alertRules";
import { notifyPhones } from "./push";
import { MAX_PENDING_AGE_MS, queueSpeech } from "./speaker";
import { getOwn, requireScope } from "./access";
import { reminderSpeech } from "./speech";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TITLE = 100;
export const MAX_ACTIVE = 100;

export const getReminders = query({
  args: { type: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const reminders = await ctx.db.query("reminders").withIndex("by_teddy", (q) => q.eq("teddy", scope)).order("desc").take(200);
    return args.type ? reminders.filter((r) => r.type === args.type) : reminders;
  },
});

const reminderFields = {
  title: v.string(),
  description: v.optional(v.string()),
  time: v.string(),
  date: v.string(),
  type: v.string(),
  icon: v.string(),
  // Computed in the browser from the picked date + time in the caregiver's timezone
  fireAt: v.number(),
  repeatDaily: v.optional(v.boolean()),
};

function checked<T extends { title: string; fireAt: number; repeatDaily?: boolean }>(args: T): T {
  const title = args.title.trim();
  if (!title) throw new Error("Reminder needs a title");
  if (title.length > MAX_TITLE) throw new Error(`Keep the title under ${MAX_TITLE} letters`);
  let fireAt = args.fireAt;
  const now = Date.now();
  if (fireAt <= now) {
    if (!args.repeatDaily) throw new Error("That date and time has already passed");
    fireAt += Math.ceil((now - fireAt) / DAY_MS) * DAY_MS;
  }
  return { ...args, title, fireAt };
}

async function schedule(ctx: MutationCtx, reminderId: Id<"reminders">, fireAt: number) {
  const scheduledJobId = await ctx.scheduler.runAt(fireAt, internal.reminders.fire, { reminderId });
  await ctx.db.patch(reminderId, { scheduledJobId });
  await ctx.scheduler.runAfter(0, internal.speech.prepareReminder, { reminderId });
}

export const addReminder = mutation({
  args: reminderFields,
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const fields = checked(args);
    const active = await ctx.db.query("reminders").withIndex("by_teddy_and_isActive", (q) => q.eq("teddy", scope).eq("isActive", true)).take(MAX_ACTIVE);
    if (active.length >= MAX_ACTIVE) throw new Error(`There are already ${MAX_ACTIVE} reminders. Delete some first.`);
    const reminderId = await ctx.db.insert("reminders", { teddy: scope, ...fields, isActive: true });
    await schedule(ctx, reminderId, fields.fireAt);
    return reminderId;
  },
});

/** Changes a reminder. A finished one starts again at its new time. */
export const updateReminder = mutation({
  args: { id: v.id("reminders"), ...reminderFields },
  handler: async (ctx, { id, ...args }) => {
    const reminder = await getOwn(ctx, await requireScope(ctx), id);
    if (!reminder) throw new Error("That reminder no longer exists");
    const fields = checked(args);
    if (reminder.scheduledJobId) await ctx.scheduler.cancel(reminder.scheduledJobId);
    await ctx.db.patch(id, { ...fields, isActive: true, missedAt: undefined });
    await schedule(ctx, id, fields.fireAt);
  },
});

export const deleteReminder = mutation({
  args: { id: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await getOwn(ctx, await requireScope(ctx), args.id);
    if (!reminder) return;
    if (reminder.scheduledJobId) await ctx.scheduler.cancel(reminder.scheduledJobId);
    if (reminder.clip) await ctx.scheduler.runAfter(MAX_PENDING_AGE_MS, internal.speech.deleteFile, { storageId: reminder.clip.storageId });
    await ctx.db.delete(args.id);
  },
});

// Runs on Convex's scheduler at reminder.fireAt — works with no browser open.
export const fire = internalMutation({
  args: { reminderId: v.id("reminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder || !reminder.isActive || reminder.fireAt === undefined) return;

    const { text: message, ready } = await reminderSpeech(ctx, reminder);
    await ctx.db.insert("alerts", {
      teddy: reminder.teddy,
      type: "reminder",
      message,
      said: { time: reminder.time, title: reminder.title },
      timestamp: Date.now(),
      resolved: false,
      medicine: isMedicine(reminder) ? reminder.title : undefined,
    });
    const commandId = await queueSpeech(ctx, reminder.teddy, {
      text: message,
      reminderId: reminder._id,
      ready,
    });
    await ctx.scheduler.runAfter(MAX_PENDING_AGE_MS, internal.reminders.checkSaid, { reminderId: reminder._id, commandId });

    if (reminder.repeatDaily) {
      const fireAt = reminder.fireAt + DAY_MS;
      const scheduledJobId = await ctx.scheduler.runAt(fireAt, internal.reminders.fire, { reminderId: reminder._id });
      await ctx.db.patch(reminder._id, { fireAt, scheduledJobId, lastFiredAt: Date.now() });
      if (!ready) await ctx.scheduler.runAfter(0, internal.speech.prepareReminder, { reminderId: reminder._id }); // for tomorrow
    } else {
      await ctx.db.patch(reminder._id, { isActive: false, scheduledJobId: undefined, lastFiredAt: Date.now() });
    }
  },
});

// Runs once the teddy no longer has time to fetch a reminder: if it never did, the caregiver
// is told, because the reminder may be about medicine.
export const checkSaid = internalMutation({
  args: { reminderId: v.id("reminders"), commandId: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.db.get(args.commandId);
    const reminder = await ctx.db.get(args.reminderId);
    if (!command || !reminder) return;
    if (command.status === "sent") {
      if (reminder.missedAt !== undefined) await ctx.db.patch(reminder._id, { missedAt: undefined });
      return;
    }
    if (command.status !== "failed") {
      await ctx.db.patch(command._id, { status: "expired", error: "Teddy did not check in within 15 minutes" });
    }
    await ctx.db.patch(reminder._id, { missedAt: command.timestamp });
    await notifyPhones(ctx, reminder.teddy, "reminder_missed", command.timestamp, reminder.title);
  },
});
