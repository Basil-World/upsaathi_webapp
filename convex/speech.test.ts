/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { MAX_SPEECH_CHARS } from "./speaker";
import { COMMON_PHRASES, NOT_RECOGNISED_SPEECH, SPEAKER_TEST } from "./phrases";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-12-29T10:00:00Z").getTime();
const MIN = 60_000;
const REMINDER = { title: "Bath", time: "10:30", date: "Today", type: "General", icon: "🛁", fireAt: START + 30 * MIN };
const WAV = btoa(String.fromCharCode(...new TextEncoder().encode("RIFF"), ...new Array(60).fill(0)));
let made: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubEnv("GOOGLE_TTS_API_KEY", "test");
  made = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    made.push(JSON.parse(init.body).input.text);
    return new Response(JSON.stringify({ audioContent: WAV }));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
type T = ReturnType<typeof convexTest>;
const soon = async (t: T) => {
  vi.advanceTimersByTime(10);
  await t.finishInProgressScheduledFunctions();
};

test("the common sentences fit the speaker and are made once", async () => {
  expect(COMMON_PHRASES.every((p) => p.length <= MAX_SPEECH_CHARS)).toBe(true);
  const t = convexTest(schema, modules);
  await t.action(internal.speech.prepare, {});
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1000));
  expect([...made].sort()).toEqual([...COMMON_PHRASES].sort());
  expect(await t.action(internal.speech.prepare, {})).toEqual({ made: 0, left: 0 });
  // Ready at once, and nothing new is made
  const id = await t.mutation(api.health.sendTestSound, { payload: SPEAKER_TEST });
  expect(await t.query(api.health.getCommand, { id })).toMatchObject({ status: "pending", audioUrl: expect.any(String) });
  expect(made).toHaveLength(COMMON_PHRASES.length);
});

test("without a speech key, preparing stops at once", async () => {
  vi.stubEnv("GOOGLE_TTS_API_KEY", "");
  const t = convexTest(schema, modules);
  expect(await t.action(internal.speech.prepare, {})).toEqual({ made: 0, left: COMMON_PHRASES.length });
});

test("kept clips survive the daily clean-up", async () => {
  const t = convexTest(schema, modules);
  const id = await t.mutation(api.health.sendTestSound, { payload: NOT_RECOGNISED_SPEECH });
  await soon(t);
  const { audioUrl } = (await t.query(api.health.getCommand, { id }))!;
  vi.setSystemTime(START + 25 * 60 * MIN);
  await t.mutation(internal.cleanup.deleteOldFiles, {});
  const again = await t.mutation(api.health.sendTestSound, { payload: NOT_RECOGNISED_SPEECH });
  expect(await t.query(api.health.getCommand, { id: again })).toMatchObject({ status: "pending", audioUrl });
  expect(await t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length)).toBe(1);
});

test("a reminder's speech is made when it is saved, and again when it changes", async () => {
  const t = convexTest(schema, modules);
  const reminderId = await t.mutation(api.reminders.addReminder, REMINDER);
  await soon(t);
  expect(made).toEqual(["It is 10:30, time for Bath"]);
  await t.mutation(api.reminders.updateReminder, { id: reminderId, ...REMINDER, title: "Shower" });
  await soon(t);
  expect(made).toHaveLength(2);
  await t.mutation(internal.reminders.fire, { reminderId });
  expect(await t.mutation(internal.speaker.claimNext, { deviceId: "teddy-esp32" })).toMatchObject({ text: "It is 10:30, time for Shower", audio_url: expect.any(String) });
  expect(made).toHaveLength(2);
  // The replaced file goes, and the last one when the reminder is deleted
  await t.mutation(api.reminders.deleteReminder, { id: reminderId });
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(MIN));
  expect(await t.run(async (ctx) => (await ctx.db.system.query("_storage").collect()).length)).toBe(0);
});

test("if a reminder's speech couldn't be made early, it is made when due", async () => {
  vi.stubEnv("GOOGLE_TTS_API_KEY", "");
  const t = convexTest(schema, modules);
  const reminderId = await t.mutation(api.reminders.addReminder, REMINDER);
  await soon(t);
  vi.stubEnv("GOOGLE_TTS_API_KEY", "test");
  await t.mutation(internal.reminders.fire, { reminderId });
  await soon(t);
  expect(made).toEqual(["It is 10:30, time for Bath"]);
});
