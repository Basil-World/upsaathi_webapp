/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-10-11T10:00:00Z").getTime();
const SECOND = 1000;

// What the teddy sends: POST /api/cry-detected
const postCry = (t: ReturnType<typeof convexTest>, body: unknown) =>
  t.fetch("/api/cry-detected", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("cry detection: POST /api/cry-detected", () => {
  test("a cry creates one unresolved alert the app can see", async () => {
    const t = convexTest(schema, modules);
    const res = await postCry(t, { message: "Cry detected", confidence: 0.92 });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, merged: false });

    const alerts = await t.query(api.alerts.getAlerts, {});
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      type: "cry_detection",
      message: "Cry detected",
      resolved: false,
      count: 1,
      confidence: 0.92,
      timestamp: START,
      lastDetectedAt: START,
    });
    expect(await t.query(api.alerts.getCryHistory, {})).toHaveLength(1);
  });

  test("repeated cries within 5 minutes merge into one episode", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, { confidence: 0.86 });
    vi.advanceTimersByTime(30 * SECOND);
    await postCry(t, { confidence: 0.97 });
    vi.advanceTimersByTime(30 * SECOND);
    const res = await postCry(t, { confidence: 0.9 });
    expect(await res.json()).toMatchObject({ merged: true });

    const alerts = await t.query(api.alerts.getAlerts, {});
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      count: 3,
      confidence: 0.97, // highest score in the episode
      timestamp: START, // first heard
      lastDetectedAt: START + 60 * SECOND, // last heard
    });
  });

  test("a cry after 5 minutes of silence starts a new episode", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, {});
    vi.advanceTimersByTime(5 * 60 * SECOND);
    await postCry(t, {});

    const alerts = await t.query(api.alerts.getAlerts, {});
    expect(alerts).toHaveLength(2);
    expect(alerts.map((a) => a.count)).toEqual([1, 1]);
  });

  test("bad or missing input is still recorded safely", async () => {
    const t = convexTest(schema, modules);
    expect((await postCry(t, "not json")).status).toBe(200);
    vi.advanceTimersByTime(5 * 60 * SECOND);
    await postCry(t, { message: "  ", confidence: 1.7 });
    vi.advanceTimersByTime(5 * 60 * SECOND);
    await postCry(t, { message: "x".repeat(500), confidence: "high" });

    const [longMsg, clamped, noJson] = await t.query(api.alerts.getAlerts, {});
    expect(noJson.message).toBe("Cry detected");
    expect(noJson.confidence).toBeUndefined();
    expect(clamped).toMatchObject({ message: "Cry detected", confidence: 1 });
    expect(longMsg.message).toHaveLength(200);
    expect(longMsg.confidence).toBeUndefined();
  });

  test("/status test cries are hidden from parents and never split an episode", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, { message: "Cry detected" });
    vi.advanceTimersByTime(10 * SECOND);
    await postCry(t, { message: "[STATUS TEST] cry pipeline 123" });
    vi.advanceTimersByTime(20 * SECOND);
    await postCry(t, { message: "Cry detected" });

    const alerts = await t.query(api.alerts.getAlerts, {});
    expect(alerts).toHaveLength(1);
    expect(alerts[0].count).toBe(2);
    const history = await t.query(api.alerts.getCryHistory, {});
    expect(history.some((a) => a.message.startsWith("[STATUS TEST]"))).toBe(false);

    // ...but the /status dashboard still sees it arrive
    const status = await t.query(api.health.getSystemStatus, {});
    expect(status.latestAlert?.message).toBe("[STATUS TEST] cry pipeline 123");
  });
});

describe("cry detection: caregiver actions", () => {
  test("\"I've checked on the baby\" resolves every open cry alert, and nothing else", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, {});
    vi.advanceTimersByTime(5 * 60 * SECOND);
    await postCry(t, {});
    await t.fetch("/api/fall-detected", { method: "POST", body: JSON.stringify({ accelDeviation: 2.5 }) });

    const resolved = await t.mutation(api.alerts.resolveAllOfType, { type: "cry_detection" });
    expect(resolved).toBe(2);

    const open = await t.query(api.alerts.getAlerts, {});
    expect(open.map((a) => a.type)).toEqual(["fall_detection"]);
    const history = await t.query(api.alerts.getCryHistory, {});
    expect(history.every((a) => a.resolved && a.resolvedAt! - (START + 5 * 60 * SECOND) < SECOND)).toBe(true);
  });

  test("the same crying doesn't alarm again right after the caregiver checked", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, {});
    await t.mutation(api.alerts.resolveAllOfType, { type: "cry_detection" });
    vi.advanceTimersByTime(50 * SECOND);
    expect(await (await postCry(t, {})).json()).toMatchObject({ merged: true });

    expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(0);
    const history = await t.query(api.alerts.getCryHistory, {});
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ resolved: true, count: 2 });
  });

  test("crying that carries on alarms again 5 minutes after the caregiver checked", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, {});
    await t.mutation(api.alerts.resolveAllOfType, { type: "cry_detection" });
    for (let i = 0; i < 10; i++) {
      expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(0);
      vi.advanceTimersByTime(30 * SECOND); // the teddy reports ongoing crying every 30 s
      await postCry(t, {});
    }
    const open = await t.query(api.alerts.getAlerts, {});
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ count: 1, timestamp: START + 5 * 60 * SECOND });
  });

  test("history is newest first and includes checked episodes", async () => {
    const t = convexTest(schema, modules);
    await postCry(t, { message: "first" });
    await t.mutation(api.alerts.resolveAllOfType, { type: "cry_detection" });
    vi.advanceTimersByTime(5 * 60 * SECOND);
    await postCry(t, { message: "second" });

    const history = await t.query(api.alerts.getCryHistory, {});
    expect(history.map((a) => [a.message, a.resolved])).toEqual([
      ["second", false],
      ["first", true],
    ]);
  });
});

describe("fall detection: POST /api/fall-detected", () => {
  test("keeps numeric sensor values and drops invalid ones", async () => {
    const t = convexTest(schema, modules);
    const res = await t.fetch("/api/fall-detected", {
      method: "POST",
      body: JSON.stringify({ accelDeviation: 3.2, gyroMagnitude: "fast", freefallDetected: true }),
    });
    expect(res.status).toBe(200);
    const [fall] = await t.query(api.alerts.getFallHistory, {});
    expect(fall).toMatchObject({
      type: "fall_detection",
      message: "Fall detected by hardware!",
      accelDeviation: 3.2,
      freefallDetected: true,
    });
    expect(fall.gyroMagnitude).toBeUndefined();
  });

  const postFall = (t: ReturnType<typeof convexTest>, accelDeviation: number) =>
    t.fetch("/api/fall-detected", { method: "POST", body: JSON.stringify({ accelDeviation }) });

  test("one fall that triggers the sensor several times is one alert", async () => {
    const t = convexTest(schema, modules);
    // The real pattern seen from the teddy: 5 reports in 35 seconds
    for (const [gap, accel] of [[0, 1.5], [4, 1.01], [7, 8.87], [21, 24.86], [3, 6.58]]) {
      vi.advanceTimersByTime(gap * SECOND);
      await postFall(t, accel);
    }
    const open = await t.query(api.alerts.getAlerts, {});
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ count: 5, accelDeviation: 24.86, timestamp: START });
  });

  test("a second fall a minute after the first was checked alarms again", async () => {
    const t = convexTest(schema, modules);
    await postFall(t, 3);
    await t.mutation(api.alerts.resolveAllOfType, { type: "fall_detection" });
    vi.advanceTimersByTime(20 * SECOND);
    await postFall(t, 2);
    expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(0);
    vi.advanceTimersByTime(40 * SECOND);
    await postFall(t, 4);
    expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(1);
  });
});

// Compile-time check (npx tsc -p convex): recordCry must stay internal so the
// public API can't be used to fake detections.
// @ts-expect-error recordCry is not part of the public api
export const _recordCryIsNotPublic = api.alerts.recordCry;
void internal.alerts.recordCry;
