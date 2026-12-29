/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { isMedicine } from "./alertRules";
import { STARTER_SIGNS } from "./signTemplates";

const modules = import.meta.glob("./**/*.ts");
const MIN = 60_000;
const START = new Date("2026-12-29T10:00:00Z").getTime();
type T = ReturnType<typeof convexTest>;
const post = (t: T, path: string) => t.fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
const REMINDER = { title: "Cough syrup", time: "10:30", date: "Today", type: "Important", icon: "⏰", fireAt: START + 30 * MIN };
const fire = async (t: T, fields: Partial<typeof REMINDER> = {}) => {
  const reminderId = await t.mutation(api.reminders.addReminder, { ...REMINDER, ...fields });
  await t.mutation(internal.reminders.fire, { reminderId });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("medicine", () => {
  test("is recognised by its picture or its name", () => {
    expect(isMedicine({ icon: "💊", title: "Morning" })).toBe(true);
    expect(isMedicine({ icon: "⏰", title: "Two Tablets" })).toBe(true);
    expect(isMedicine({ icon: "⏰", title: "മരുന്ന്" })).toBe(true);
    expect(isMedicine({ icon: "🍽️", title: "Food" })).toBe(false);
  });

  test("the answer is reported, and can be changed", async () => {
    const t = convexTest(schema, modules);
    await fire(t);
    const [alert] = await t.query(api.alerts.getAlerts, {});
    expect((await t.query(api.reports.detections, { since: 0 })).medicine).toMatchObject([{ name: "Cough syrup", at: START }]);
    await t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "not_given" });
    vi.setSystemTime(START + 20 * MIN);
    await t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "given" });
    expect(await t.query(api.alerts.getAlerts, {})).toEqual([]);
    expect((await t.query(api.reports.detections, { since: 0 })).medicine).toMatchObject([{ outcome: "given", answeredAt: START + 20 * MIN }]);
  });

  test("clearing the other reminders leaves it waiting", async () => {
    const t = convexTest(schema, modules);
    await fire(t);
    await fire(t, { title: "Bath" });
    expect(await t.mutation(api.alerts.resolveAllOfType, { type: "reminder" })).toBe(1);
    expect(await t.query(api.alerts.getAlerts, {})).toMatchObject([{ medicine: "Cough syrup" }]);
  });

  test("other reminders can't be answered and stay out of the report", async () => {
    const t = convexTest(schema, modules);
    await fire(t, { title: "Bath" });
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await expect(t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "given" })).rejects.toThrow("Only medicine");
    expect((await t.query(api.reports.detections, { since: 0 })).medicine).toEqual([]);
  });
});

describe("limits", () => {
  test("20 sign readings in 10 minutes; teaching is counted apart", async () => {
    const t = convexTest(schema, modules);
    const add = (n: number, createdAt: number) =>
      t.run(async (ctx) => {
        for (let i = 0; i < n; i++) await ctx.db.insert("sign_captures", { deviceId: "teddy-001", source: "app", status: "done", requestedFrames: 5, intervalMs: 400, frames: [], createdAt });
      });
    await add(19, START - 5 * MIN);
    await add(30, START - 11 * MIN); // too long ago to count
    await t.mutation(api.signCamera.requestCapture, {});
    vi.setSystemTime(START + MIN);
    await expect(t.mutation(api.signCamera.requestCapture, {})).rejects.toThrow("Try again in a few minutes");
    const signId = await t.mutation(api.signs.createSign, { name: "Water" });
    await t.mutation(api.signCamera.requestCapture, { teachSignId: signId });
    vi.setSystemTime(START + 12 * MIN);
    await t.mutation(api.signCamera.requestCapture, {});
  });

  test("60 story pages in 10 minutes, and a reminder is still said", async () => {
    const t = convexTest(schema, modules);
    const page = { story: "moon", page: 0 };
    const { STORIES } = await import("./storyData");
    page.story = STORIES[0].id;
    for (let i = 0; i < 60; i++) await t.mutation(api.stories.readPage, page);
    await expect(t.mutation(api.stories.readPage, page)).rejects.toThrow("Try again in a few minutes");
    await fire(t);
    expect(await t.run(async (ctx) => (await ctx.db.query("hardware_commands").order("desc").first())?.payload)).toContain("Cough syrup");
    vi.setSystemTime(START + 11 * MIN);
    await t.mutation(api.stories.readPage, page);
  });

  test("cries and falls are never limited", async () => {
    const t = convexTest(schema, modules);
    for (let i = 0; i < 80; i++) {
      vi.setSystemTime(START + i * 1000);
      expect((await post(t, "/api/cry-detected")).status).toBe(200);
      expect((await post(t, "/api/fall-detected")).status).toBe(200);
    }
    expect((await t.query(api.alerts.getFallHistory, {})).reduce((n, a) => n + (a.count ?? 1), 0)).toBe(80);
  });

  test("at most 100 waiting reminders, and no endless titles", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.reminders.addReminder, { ...REMINDER, title: "a".repeat(101) })).rejects.toThrow("under 100");
    for (let i = 0; i < 100; i++) await t.mutation(api.reminders.addReminder, REMINDER);
    await expect(t.mutation(api.reminders.addReminder, REMINDER)).rejects.toThrow("already 100");
  });
});

describe("the sign Gun", () => {
  test("is not a starter sign", () => {
    expect(STARTER_SIGNS).toHaveLength(15);
    expect(STARTER_SIGNS.map((s) => s.name)).not.toContain("Gun");
  });

  test("a saved starter one is removed with its examples; one made by a caregiver stays", async () => {
    const t = convexTest(schema, modules);
    const hand = Array.from({ length: 21 }, (_, i) => ({ x: i / 21, y: i / 21 }));
    const signId = await t.mutation(api.signs.createSign, { name: "Gun" });
    await t.mutation(api.signs.addPhoneSamples, { signId, samples: [{ landmarks: hand, aspect: 1 }] });
    expect(await t.mutation(internal.signs.removeStarterGun, {})).toBe(false);
    await t.run(async (ctx) => void (await ctx.db.insert("sign_samples", { signId, landmarks: hand, aspect: 1, source: "starter", createdAt: START })));
    expect(await t.mutation(internal.signs.removeStarterGun, {})).toBe(true);
    expect(await t.query(api.signs.listSigns, {})).toEqual([]);
    expect(await t.run((ctx) => ctx.db.query("sign_samples").collect())).toEqual([]);
    expect(await t.mutation(internal.signs.removeStarterGun, {})).toBe(false);
  });
});
