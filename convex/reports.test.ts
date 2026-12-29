/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const HOUR = 60 * 60 * 1000;
const START = new Date("2026-10-11T10:00:00Z").getTime();

const post = (t: ReturnType<typeof convexTest>, path: string, body: unknown = {}) =>
  t.fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("weekly report", () => {
  test("lists cries and falls since a moment, without older ones or tests", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/api/cry-detected");
    vi.setSystemTime(START + 2 * HOUR);
    await post(t, "/api/cry-detected");
    await post(t, "/api/cry-detected", { message: "[STATUS TEST] x" });
    await post(t, "/api/fall-detected");

    const report = await t.query(api.reports.detections, { since: START + HOUR });
    expect(report.cries).toEqual([START + 2 * HOUR]);
    expect(report.falls).toMatchObject([{ at: expect.closeTo(START + 2 * HOUR, -2), checked: false }]);
  });

  test("a cry that goes on is counted once", async () => {
    const t = convexTest(schema, modules);
    await post(t, "/api/cry-detected");
    vi.advanceTimersByTime(60_000);
    await post(t, "/api/cry-detected");
    expect((await t.query(api.reports.detections, { since: START - HOUR })).cries).toEqual([START]);
  });

  test("records each hour the teddy was connected once, and ignores other devices", async () => {
    const t = convexTest(schema, modules);
    const checkIn = (device: string) => t.fetch(`/api/hardware-sync?device=${device}`);
    await checkIn("laptop");
    expect((await t.query(api.reports.detections, { since: 0 })).trackedFrom).toBeNull();
    await checkIn("teddy-esp32");
    vi.advanceTimersByTime(10_000);
    await checkIn("teddy-esp32");
    vi.setSystemTime(START + 3 * HOUR + 5);
    await checkIn("teddy-esp32");

    expect(await t.query(api.reports.detections, { since: START })).toMatchObject({
      onlineHours: [START, START + 3 * HOUR],
      trackedFrom: START,
    });
  });
});

describe("child profile", () => {
  test("is empty at first, then keeps one profile", async () => {
    const t = convexTest(schema, modules);
    expect(await t.query(api.childProfile.get, {})).toBeNull();
    await t.mutation(api.childProfile.save, { name: "  Anu ", age: 5 });
    await t.mutation(api.childProfile.save, { name: "Anu", age: 6 });
    expect(await t.query(api.childProfile.get, {})).toEqual({ name: "Anu", age: 6 });
  });

  test("refuses an empty name and an impossible age", async () => {
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.childProfile.save, { name: " " })).rejects.toThrow("name");
    await expect(t.mutation(api.childProfile.save, { name: "Anu", age: 5.5 })).rejects.toThrow("age");
  });
});
