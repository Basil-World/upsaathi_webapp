/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const MIN = 60_000;
const START = new Date("2026-10-11T10:00:00Z").getTime();
type T = ReturnType<typeof convexTest>;

const post = (t: T, path: string, body: unknown = {}) => t.fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const addPhone = (t: T) => t.run(async (ctx) => void (await ctx.db.insert("push_subscriptions", { endpoint: "https://fcm.googleapis.com/x", p256dh: "a", auth: "b", createdAt: START })));
// The notifications waiting to be sent (pushNode needs Node, so they are not run here)
const sent = (t: T) => t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((f) => f.name.startsWith("pushNode")).map((f) => f.args[0] as { kind: string; detail?: string }));
const REMINDER = { title: "Medicine", time: "10:30", date: "Today", type: "Important", icon: "💊" };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("what happened", () => {
  test("a false alarm is checked, keeps its note, and is left out of the report", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/api/cry-detected");
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "false_alarm", note: " TV " });
    expect(await t.query(api.alerts.getAlerts, {})).toEqual([]);
    expect((await t.query(api.alerts.getCryHistory, {}))[0]).toMatchObject({ outcome: "false_alarm", note: "TV", resolved: true });
    expect(await t.query(api.reports.detections, { since: 0 })).toMatchObject({ cries: [], reasons: [], falseAlarms: [{ type: "cry_detection" }] });
  });

  test("a reason is reported, and can be changed later without moving when it was checked", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/api/cry-detected");
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "hungry" });
    vi.setSystemTime(START + 60 * MIN);
    await t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "tired" });
    expect((await t.query(api.alerts.getCryHistory, {}))[0].resolvedAt).toBe(START);
    expect((await t.query(api.reports.detections, { since: 0 })).reasons).toMatchObject([{ outcome: "tired" }]);
  });

  test("refuses an answer that belongs to another kind of alert, and a long note", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/api/fall-detected");
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await expect(t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "hungry" })).rejects.toThrow("Unknown");
    await expect(t.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "child_fell", note: "x".repeat(201) })).rejects.toThrow("200");
  });
});

describe("a fall nobody answers", () => {
  test("is sent again twice, then stops", async () => {
    const t = convexTest(schema, modules);
    await addPhone(t);
    await post(t, "/api/fall-detected");
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await t.mutation(internal.alerts.repeatFall, { id: alert._id, attempt: 0 });
    await t.mutation(internal.alerts.repeatFall, { id: alert._id, attempt: 1 });
    expect((await sent(t)).map((s) => s.kind)).toEqual(["fall_detection", "fall_unanswered", "fall_unanswered"]);
    const waiting = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((f) => f.name.startsWith("alerts")));
    expect(waiting.map((f) => f.args[0].attempt)).toEqual([0, 1]);
  });

  test("is not sent again once checked", async () => {
    const t = convexTest(schema, modules);
    await addPhone(t);
    await post(t, "/api/fall-detected");
    const [alert] = await t.query(api.alerts.getAlerts, {});
    await t.mutation(api.alerts.resolveAlert, { id: alert._id });
    await t.mutation(internal.alerts.repeatFall, { id: alert._id, attempt: 0 });
    expect((await sent(t)).map((s) => s.kind)).toEqual(["fall_detection"]);
  });
});

describe("teddy offline", () => {
  const checkIn = (t: T) => t.fetch("/api/hardware-sync?device=teddy-esp32");
  test("tells the phones once, and once when it is back", async () => {
    const t = convexTest(schema, modules);
    await addPhone(t);
    await checkIn(t);
    vi.setSystemTime(START + 9 * MIN);
    await t.mutation(internal.health.checkTeddy, {});
    expect(await sent(t)).toEqual([]);
    vi.setSystemTime(START + 11 * MIN);
    await t.mutation(internal.health.checkTeddy, {});
    await t.mutation(internal.health.checkTeddy, {});
    await checkIn(t);
    await checkIn(t);
    expect((await sent(t)).map((s) => s.kind)).toEqual(["teddy_offline", "teddy_online"]);
  });

  test("says nothing about a teddy that never connected", async () => {
    const t = convexTest(schema, modules);
    await addPhone(t);
    await t.mutation(internal.health.checkTeddy, {});
    expect(await sent(t)).toEqual([]);
  });
});

describe("reminders", () => {
  const add = (t: T, more = {}) => t.mutation(api.reminders.addReminder, { ...REMINDER, fireAt: START + 30 * MIN, ...more });
  const commandOf = (t: T) => t.run(async (ctx) => (await ctx.db.query("hardware_commands").order("desc").first())!);

  test("one the teddy never fetched is marked as missed and the phones are told which", async () => {
    const t = convexTest(schema, modules);
    await addPhone(t);
    const reminderId = await add(t, { repeatDaily: true });
    await t.mutation(internal.reminders.fire, { reminderId });
    const missed = await commandOf(t);
    await t.mutation(internal.reminders.checkSaid, { reminderId, commandId: missed._id });
    expect((await t.query(api.reminders.getReminders, {}))[0].missedAt).toBeCloseTo(START, -2);
    expect(await sent(t)).toMatchObject([{ kind: "reminder_missed", detail: "Medicine" }]);
    expect((await commandOf(t)).status).toBe("expired");

    // The next day the teddy is on again
    await t.mutation(internal.reminders.fire, { reminderId });
    const said = await commandOf(t);
    await t.run(async (ctx) => await ctx.db.patch(said._id, { status: "sent" }));
    await t.mutation(internal.reminders.checkSaid, { reminderId, commandId: said._id });
    expect((await t.query(api.reminders.getReminders, {}))[0].missedAt).toBeUndefined();
    expect(await sent(t)).toHaveLength(1);
  });

  test("can be changed, which replaces the old time", async () => {
    const t = convexTest(schema, modules);
    const id = await add(t);
    await t.mutation(api.reminders.updateReminder, { id, ...REMINDER, title: " Vitamins ", fireAt: START + 90 * MIN });
    expect(await t.query(api.reminders.getReminders, {})).toMatchObject([{ title: "Vitamins", fireAt: START + 90 * MIN, isActive: true }]);
    const jobs = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    expect(jobs.filter((j) => j.name.startsWith("reminders")).map((j) => [j.scheduledTime, j.state.kind])).toEqual([[START + 30 * MIN, "canceled"], [START + 90 * MIN, "pending"]]);
    await expect(t.mutation(api.reminders.updateReminder, { id, ...REMINDER, fireAt: START - MIN })).rejects.toThrow("passed");
  });

  test("old reminder notifications are cleared, but never cries or falls", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(internal.reminders.fire, { reminderId: await add(t) });
    await post(t, "/api/fall-detected");
    await t.mutation(internal.cleanup.clearOldReminderAlerts, {});
    expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(2);
    vi.setSystemTime(START + 25 * 60 * MIN);
    await t.mutation(internal.cleanup.clearOldReminderAlerts, {});
    expect((await t.query(api.alerts.getAlerts, {})).map((a) => a.type)).toEqual(["fall_detection"]);
  });
});

test("test sounds are limited", async () => {
  const t = convexTest(schema, modules);
  for (let i = 0; i < 10; i++) await t.mutation(api.health.sendTestSound, {});
  await expect(t.mutation(api.health.sendTestSound, {})).rejects.toThrow("Too many");
  vi.setSystemTime(START + 11 * MIN);
  await t.mutation(api.health.sendTestSound, {});
});
