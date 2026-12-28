/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-12-28T10:00:00Z").getTime();

const post = (t: ReturnType<typeof convexTest>, body: unknown) =>
  t.fetch("/api/location", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("teddy GPS: POST /api/location", () => {
  test("stores the position and drops invalid optional fields", async () => {
    const t = convexTest(schema, modules);
    const res = await post(t, { lat: 12.9716, lng: 77.5946, accuracy: 5, speed: -1, satellites: 8 });
    expect(res.status).toBe(200);
    const row = await t.query(api.location.getLatest, {});
    expect(row).toMatchObject({ deviceId: "teddy-esp32", hasFix: true, fixAt: START, satellites: 8 });
    expect(row?.position).toEqual({ lat: 12.9716, lng: 77.5946, accuracyM: 5 });
  });

  test("keeps one row per device, holding only the newest position", async () => {
    const t = convexTest(schema, modules);
    await post(t, { lat: 1, lng: 2 });
    vi.setSystemTime(START + 30_000);
    await post(t, { lat: 3, lng: 4 });
    const rows = await t.run((ctx) => ctx.db.query("device_locations").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ position: { lat: 3, lng: 4 }, fixAt: START + 30_000 });
  });

  test.each([[{ fix: false }], [{ lat: 0, lng: 0 }]])("no fix (%j) keeps the last position and its time", async (body) => {
    const t = convexTest(schema, modules);
    await post(t, { lat: 1, lng: 2 });
    vi.setSystemTime(START + 30_000);
    expect((await post(t, body)).status).toBe(200);
    expect(await t.query(api.location.getLatest, {})).toMatchObject({
      hasFix: false, position: { lat: 1, lng: 2 }, fixAt: START, lastSeen: START + 30_000,
    });
  });

  test.each([["not json"], [{}], [{ lat: 91, lng: 0 }], [{ lat: "12", lng: 77 }], [{ lat: 12 }], [[1, 2]]])(
    "rejects %j without storing anything",
    async (body) => {
      const t = convexTest(schema, modules);
      expect((await post(t, body)).status).toBe(400);
      expect(await t.query(api.location.getLatest, {})).toBeNull();
    },
  );
});
