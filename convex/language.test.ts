/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { voiceFor } from "./clips";
import { isMalayalam, localize, MALAYALAM_PHRASES, reminderText, SPEAKER_TEST } from "./language";
import { COMMON_PHRASES } from "./phrases";
import { STARTER_SIGNS } from "./signTemplates";
import { MAX_SPEECH_CHARS } from "./speaker";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-12-29T10:00:00Z").getTime();
const MIN = 60_000;
const REMINDER = { title: "Bath", time: "10:30", date: "Today", type: "General", icon: "🛁", fireAt: START + 30 * MIN };
const WAV = btoa(String.fromCharCode(...new TextEncoder().encode("RIFF"), ...new Array(60).fill(0)));
let made: { text: string; voice: { languageCode: string; name?: string } }[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubEnv("GOOGLE_TTS_API_KEY", "test");
  vi.stubEnv("GOOGLE_TTS_VOICE", "en-IN-Wavenet-D");
  made = [];
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    const { input, voice } = JSON.parse(init.body);
    made.push({ text: input.text, voice });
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

test("a reminder has the time as people say it", () => {
  const at = (time: string) => reminderText({ time, title: "Bath" }, "ml");
  expect(at("10:00")).toBe("രാവിലെ 10 മണിയായി. ഓർമ്മിപ്പിക്കുന്നു: Bath");
  expect(at("14:30")).toBe("ഉച്ചയ്ക്ക് 2:30 ആയി. ഓർമ്മിപ്പിക്കുന്നു: Bath");
  expect(at("00:05")).toContain("രാത്രി 12:05");
  expect(at("12:00")).toContain("ഉച്ചയ്ക്ക് 12 മണിയായി");
  expect(at("18:00")).toContain("വൈകുന്നേരം 6 മണിയായി");
  expect(at("soon")).toContain("soon");
  expect(reminderText({ time: "10:30", title: "Bath" }, "en")).toBe("It is 10:30, time for Bath");
  expect(reminderText({ time: "23:59", title: "x".repeat(100) }, "ml").length).toBeLessThanOrEqual(MAX_SPEECH_CHARS);
});

test("the voice follows the letters", () => {
  expect(voiceFor("Hello")).toEqual({ languageCode: "en-IN", name: "en-IN-Wavenet-D" });
  expect(voiceFor("നന്ദി")).toEqual({ languageCode: "ml-IN" });
  vi.stubEnv("GOOGLE_TTS_LANGUAGE", "ml-IN");
  vi.stubEnv("GOOGLE_TTS_VOICE", "ml-IN-Wavenet-A");
  expect(voiceFor("നന്ദി")).toEqual({ languageCode: "ml-IN", name: "ml-IN-Wavenet-A" });
});

test("all starter signs and common sentences have Malayalam", () => {
  for (const { name } of STARTER_SIGNS) expect(isMalayalam(localize(name, "ml")), name).toBe(true);
  for (const [english, malayalam] of Object.entries(MALAYALAM_PHRASES)) {
    expect(COMMON_PHRASES, english).toContain(english);
    expect(COMMON_PHRASES).toContain(malayalam);
  }
  expect(localize("Grandma is here", "ml")).toBe("Grandma is here");
});

test("changing the teddy's language changes what it says, with speech made ahead", async () => {
  const t = convexTest(schema, modules);
  expect(await t.query(api.teddyLanguage.get, {})).toBe("en");
  await t.mutation(api.reminders.addReminder, REMINDER);
  await soon(t);
  await t.mutation(api.teddyLanguage.set, { language: "ml" });
  await soon(t);
  expect(await t.query(api.teddyLanguage.get, {})).toBe("ml");
  const text = reminderText(REMINDER, "ml");
  expect(made.map((m) => m.text)).toEqual(["It is 10:30, time for Bath", text]);
  expect(made[1].voice).toEqual({ languageCode: "ml-IN" });

  // The same choice again does nothing
  await t.mutation(api.teddyLanguage.set, { language: "ml" });
  await soon(t);
  expect(made).toHaveLength(2);

  vi.advanceTimersByTime(30 * MIN);
  await t.finishInProgressScheduledFunctions();
  const [alert] = await t.run(async (ctx) => await ctx.db.query("alerts").collect());
  expect(alert).toMatchObject({ message: text, said: { time: "10:30", title: "Bath" } });
  const [command] = await t.run(async (ctx) => await ctx.db.query("hardware_commands").collect());
  expect(command).toMatchObject({ payload: text, status: "pending" });
  expect(made).toHaveLength(2);
});

test("the speaker test is in the teddy's language", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.teddyLanguage.set, { language: "ml" });
  const id = await t.mutation(api.health.sendTestSound, { payload: SPEAKER_TEST });
  await soon(t);
  expect(await t.run(async (ctx) => (await ctx.db.get(id))?.payload)).toBe(MALAYALAM_PHRASES[SPEAKER_TEST]);
});

test("a phone keeps its own language for notifications", async () => {
  const t = convexTest(schema, modules);
  const phone = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "k", auth: "a" };
  const saved = async () => (await t.query(internal.push.listPhones, {}))[0].language;
  await t.mutation(api.push.subscribe, { ...phone, language: "ml" });
  expect(await saved()).toBe("ml");
  await t.mutation(api.push.subscribe, phone);
  expect(await saved()).toBeUndefined();
});
