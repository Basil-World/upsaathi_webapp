"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import mqtt from "mqtt";

// Publishes the ESP32-CAM trigger. The payload matches the camera firmware:
//   {"type":"capture_image_sequence","count":5,"interval_ms":400,"sequence_id":"<capture id>"}
// The camera echoes sequence_id back as the x-sequence-id header on each upload.
//
// Environment variables (optional; defaults match the hardware team's firmware):
//   CAMERA_MQTT_URL    default: the camera's broker, mqtt://broker.hivemq.com:1883,
//                      falling back to its WebSocket endpoint wss://broker.hivemq.com:8884/mqtt
//   CAMERA_MQTT_TOPIC  default upsaathi/devices/teddy-001/camera/trigger

const DEFAULT_URLS = ["mqtt://broker.hivemq.com:1883", "wss://broker.hivemq.com:8884/mqtt"];
const DEFAULT_TOPIC = "upsaathi/devices/teddy-001/camera/trigger";

export const publishTrigger = internalAction({
  args: { captureId: v.id("sign_captures"), count: v.number(), intervalMs: v.number() },
  handler: async (ctx, args) => {
    const payload = JSON.stringify({
      type: "capture_image_sequence",
      count: args.count,
      interval_ms: args.intervalMs,
      sequence_id: args.captureId,
    });
    const urls = process.env.CAMERA_MQTT_URL ? [process.env.CAMERA_MQTT_URL] : DEFAULT_URLS;
    const failures: string[] = [];
    for (const url of urls) {
      try {
        const client = await mqtt.connectAsync(url, {
          clientId: `upsaathi_convex_${Math.random().toString(16).slice(2, 10)}`,
          connectTimeout: 8_000,
          reconnectPeriod: 0,
        });
        try {
          await client.publishAsync(process.env.CAMERA_MQTT_TOPIC || DEFAULT_TOPIC, payload, { qos: 1 });
        } finally {
          await client.endAsync();
        }
        console.log(`Camera trigger published via ${url}`);
        failures.length = 0;
        break;
      } catch (e) {
        failures.push(`${url}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    const error = failures.length ? `Camera trigger failed (${failures.join("; ")})` : undefined;
    if (error) console.error(error);
    await ctx.runMutation(internal.signCamera.markTriggered, { captureId: args.captureId, error });
  },
});
