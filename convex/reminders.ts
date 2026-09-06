import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getReminders = query({
  args: { type: v.optional(v.string()) },
  handler: async (ctx, args) => {
    let reminders = await ctx.db.query("reminders").collect();
    if (args.type) {
      reminders = reminders.filter(r => r.type === args.type);
    }
    return reminders;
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
  },
  handler: async (ctx, args) => {
    const reminderId = await ctx.db.insert("reminders", {
      ...args,
      isActive: true,
    });
    return reminderId;
  },
});

export const triggerHardwareReminder = mutation({
  args: {
    title: v.string(),
    time: v.string(),
  },
  handler: async (ctx, args) => {
    console.log(`⏰ REMINDER FIRED: "${args.title}" at ${args.time}! Sending to ESP32...`);

    // 1. Insert alert for the UI Island
    await ctx.db.insert("alerts", {
      type: "reminder",
      message: `It is ${args.time}, time for ${args.title}`,
      timestamp: Date.now(),
      resolved: false,
    });
    
    // 2. Insert command for ESP32
    await ctx.db.insert("hardware_commands", {
      action: "play_voice",
      payload: `It is ${args.time}, time for ${args.title}`,
      audio_url: "https://actions.google.com/sounds/v1/alarms/alarm_clock.ogg", // Placeholder mock for testing
      status: "pending",
      timestamp: Date.now(),
    });
  },
});
