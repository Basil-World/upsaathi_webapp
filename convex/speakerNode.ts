"use node";

import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import mqtt from "mqtt";

// Environment variables (set in the Convex dashboard -> Settings -> Environment Variables):
//   GOOGLE_TTS_API_KEY   Google Cloud API key with the Text-to-Speech API enabled (required)
//   GOOGLE_TTS_LANGUAGE  e.g. en-IN (default), hi-IN, ml-IN
//   GOOGLE_TTS_VOICE     optional voice name, e.g. en-IN-Wavenet-D
//   MQTT_URL             e.g. mqtts://<deployment>.emqxsl.com:8883 (required)
//   MQTT_USERNAME / MQTT_PASSWORD   EMQX Cloud authentication credentials (required)
//   MQTT_TOPIC           default upsaathi/teddy/reminders

const SAMPLE_RATE = 16000; // 16 kHz mono 16-bit: small files, easy for the ESP32 I2S DAC
const DEFAULT_TOPIC = "upsaathi/teddy/reminders";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Convex env var ${name} is not set`);
  return value;
}

async function synthesizeWav(text: string): Promise<Buffer> {
  const res = await fetch("https://texttospeech.googleapis.com/v1/text:synthesize", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": requireEnv("GOOGLE_TTS_API_KEY"),
    },
    body: JSON.stringify({
      input: { text },
      voice: {
        languageCode: process.env.GOOGLE_TTS_LANGUAGE || "en-IN",
        ...(process.env.GOOGLE_TTS_VOICE ? { name: process.env.GOOGLE_TTS_VOICE } : {}),
      },
      audioConfig: { audioEncoding: "LINEAR16", sampleRateHertz: SAMPLE_RATE },
    }),
  });
  if (!res.ok) {
    throw new Error(`Google TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const { audioContent } = (await res.json()) as { audioContent?: string };
  if (!audioContent) throw new Error("Google TTS returned no audio");
  const audio = Buffer.from(audioContent, "base64");
  // LINEAR16 responses already carry a WAV header; wrap raw PCM just in case.
  return audio.subarray(0, 4).toString("ascii") === "RIFF" ? audio : wrapPcmAsWav(audio);
}

function wrapPcmAsWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function publish(message: object): Promise<void> {
  const client = await mqtt.connectAsync(requireEnv("MQTT_URL"), {
    username: requireEnv("MQTT_USERNAME"),
    password: requireEnv("MQTT_PASSWORD"),
    clientId: `upsaathi_convex_${Math.random().toString(16).slice(2, 10)}`,
    connectTimeout: 10_000,
    reconnectPeriod: 0,
  });
  try {
    // QoS 1: resolves once the broker has accepted the message
    await client.publishAsync(process.env.MQTT_TOPIC || DEFAULT_TOPIC, JSON.stringify(message), { qos: 1 });
  } finally {
    await client.endAsync();
  }
}

export const deliver = internalAction({
  args: { id: v.id("hardware_commands") },
  handler: async (ctx, args) => {
    const command = await ctx.runQuery(internal.speaker.getForDelivery, { id: args.id });
    if (!command) return;

    try {
      const wav = await synthesizeWav(command.payload);
      const storageId = await ctx.storage.store(new Blob([new Uint8Array(wav)], { type: "audio/wav" }));
      const audioUrl: string = await ctx.runMutation(internal.speaker.markAudioReady, { id: args.id, storageId });

      await publish({
        id: args.id,
        action: command.action,
        text: command.payload,
        audio_url: audioUrl,
      });
      await ctx.runMutation(internal.speaker.markSent, { id: args.id });
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      console.error(`Speaker delivery failed for ${args.id}: ${error}`);
      await ctx.runMutation(internal.speaker.markFailed, { id: args.id, error });
    }
  },
});
