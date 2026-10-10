import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  journals: defineTable({
    title: v.string(),
    content: v.string(),
    mood: v.string(), // e.g., 'Positive', 'Anxious'
    tags: v.optional(v.array(v.string())),
    timestamp: v.number(),
  }),
  reminders: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    time: v.string(), // e.g., '14:00'
    date: v.string(), // e.g., '13 Feb, Mon' or '2023-02-13'
    isActive: v.boolean(),
    type: v.string(), // e.g., 'Important', 'General', 'Daily Task'
    icon: v.string(), // e.g., '🛒'
  }),
  alerts: defineTable({
    type: v.string(), // e.g., 'cry_detection'
    message: v.string(), // e.g., 'Baby is crying!'
    timestamp: v.number(),
    resolved: v.boolean(), // whether the alert has been acknowledged
    accelDeviation: v.optional(v.number()),
    gyroMagnitude: v.optional(v.number()),
    freefallDetected: v.optional(v.boolean()),
  }),
  hardware_commands: defineTable({
    action: v.string(), // e.g., 'play_voice'
    payload: v.string(), // e.g., 'It is 1:30, time for food'
    audio_url: v.optional(v.string()), // URL to the WAV file for TTS
    status: v.string(), // 'pending', 'sent'
    timestamp: v.number(),
    test: v.optional(v.boolean()), // true for status-dashboard speaker tests
    sentAt: v.optional(v.number()), // when the ESP32 picked it up
    ackedAt: v.optional(v.number()), // when the ESP32 confirmed playback
  }),
  device_heartbeats: defineTable({
    deviceId: v.string(), // e.g., 'teddy-esp32'
    lastSeen: v.number(),
    source: v.string(), // 'hardware-sync' (poll) or 'heartbeat' (explicit ping)
    rssi: v.optional(v.number()),
    firmware: v.optional(v.string()),
    uptimeMs: v.optional(v.number()),
  }).index("by_deviceId", ["deviceId"]),
  users: defineTable({
    name: v.string(),
    email: v.string(),
    role: v.string(),
    location: v.string(),
  }),
  routines: defineTable({
    title: v.string(),
    streak: v.string(),
    time: v.string(),
    icon: v.string(),
    iconBg: v.string(),
    iconColor: v.string(),
    completed: v.boolean(),
  }),
});
