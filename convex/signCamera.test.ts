/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";

// Replace the MQTT trigger (Node action) with a stub that just records the call.
const triggers: { captureId: string; count: number; intervalMs: number }[] = [];
const publishTriggerStub = internalAction({
  args: { captureId: v.id("sign_captures"), count: v.number(), intervalMs: v.number() },
  handler: async (ctx, args) => {
    triggers.push(args);
    await ctx.runMutation(internal.signCamera.markTriggered, { captureId: args.captureId });
  },
});
const modules = {
  ...import.meta.glob("./**/*.ts"),
  "./signCameraNode.ts": async () => ({ publishTrigger: publishTriggerStub }),
};

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(200).fill(7)]);
let serviceCalls: { frames: { url: string }[] }[] = [];
let serviceReply: Record<string, unknown> = {};

beforeEach(() => {
  vi.useFakeTimers();
  triggers.length = 0;
  serviceCalls = [];
  serviceReply = { sign: "Hello", mlName: "Hello", confidence: 0.82, votes: 4, framesWithHand: 5, reason: null,
    perFrame: [{ handFound: true, sign: "Hello", confidence: 0.8 }] };
  process.env.SIGN_SERVICE_URL = "https://signs.example.test";
  process.env.SIGN_SERVICE_TOKEN = "secret";
  delete process.env.CAMERA_UPLOAD_TOKEN;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url) === "https://signs.example.test/recognize") {
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer secret");
      serviceCalls.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify(serviceReply), { status: 200 });
    }
    return new Response("not mocked", { status: 503 }); // e.g. Google TTS for the spoken result
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const upload = (t: ReturnType<typeof convexTest>, headers: Record<string, string>, body: BodyInit = JPEG) =>
  t.fetch("/api/camera-snapshot", {
    method: "POST",
    headers: { "Content-Type": "image/jpeg", "x-device-id": "teddy-001", ...headers },
    body,
  });

const settle = (t: ReturnType<typeof convexTest>) => t.finishAllScheduledFunctions(vi.runAllTimers);

const capture = async (t: ReturnType<typeof convexTest>, id: Id<"sign_captures">) =>
  (await t.query(api.signCamera.recentCaptures, {})).find((c) => c._id === id)!;

describe("Read sign: app -> camera -> sign service -> speaker", () => {
  test("full sequence: trigger, 5 photos, recognised sign is spoken", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.signCamera.requestCapture, {});
    await t.finishInProgressScheduledFunctions(); // runs the (stubbed) MQTT trigger
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    expect(triggers).toEqual([{ captureId: id, count: 5, intervalMs: 400 }]);
    expect((await capture(t, id)).status).toBe("waiting_photos");

    for (let i = 1; i <= 5; i++) {
      const res = await upload(t, { "x-sequence-id": id, "x-frame-index": String(i), "x-frame-count": "5" });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ success: true, captureId: id, frame: i, complete: i === 5 });
    }
    await settle(t);

    const done = await capture(t, id);
    expect(done).toMatchObject({ status: "done", sign: "Hello", confidence: 0.82, votes: 4, framesWithHand: 5 });
    expect(done.frameUrls).toHaveLength(5);
    expect(serviceCalls).toHaveLength(1);
    expect(serviceCalls[0].frames).toHaveLength(5);

    // Sign -> text -> speech: a speaker command saying the sign was queued
    const speech = await t.query(api.health.getCommand, { id: done.speechCommandId! });
    expect(speech?.payload).toBe("Hello");
  });

  test("photos without a sequence id (current firmware) join the open request", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.signCamera.requestCapture, { frames: 3 });
    for (let i = 0; i < 3; i++) expect((await upload(t, {})).status).toBe(200);
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", sign: "Hello" });
    expect((await t.query(api.signCamera.recentCaptures, {})).length).toBe(1);
  });

  test("photos the app didn't ask for still get recognised", async () => {
    const t = convexTest(schema, modules);
    for (let i = 1; i <= 5; i++) await upload(t, { "x-frame-index": String(i), "x-frame-count": "5" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c).toMatchObject({ source: "camera", status: "done", sign: "Hello" });
  });

  test("if only some photos arrive, the ones that did are used after a timeout", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.signCamera.requestCapture, {});
    await upload(t, { "x-sequence-id": id, "x-frame-index": "1", "x-frame-count": "5" });
    await upload(t, { "x-sequence-id": id, "x-frame-index": "2", "x-frame-count": "5" });
    expect((await capture(t, id)).status).toBe("collecting");
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", sign: "Hello" });
    expect(serviceCalls[0].frames).toHaveLength(2);
  });

  test("slow uploads (~3 s per photo, as on a hotspot) are all used", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.signCamera.requestCapture, {});
    for (let i = 1; i <= 5; i++) {
      vi.advanceTimersByTime(3_000);
      await t.finishInProgressScheduledFunctions();
      const res = await upload(t, { "x-sequence-id": id, "x-frame-index": String(i), "x-frame-count": "5" });
      expect(res.status).toBe(200);
    }
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", sign: "Hello" });
    expect(serviceCalls[0].frames).toHaveLength(5);
  });

  test("camera picks the trigger up by polling (no MQTT)", async () => {
    const t = convexTest(schema, modules);
    const poll = () => t.fetch("/api/camera-trigger", { headers: { "x-device-id": "teddy-001" } });
    expect((await poll()).status).toBe(204);
    const id = await t.mutation(api.signCamera.requestCapture, {});
    const res = await poll();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ type: "capture_image_sequence", count: 5, interval_ms: 400, sequence_id: id });
    expect((await poll()).status).toBe(204); // handed out once
    expect((await capture(t, id)).status).toBe("waiting_photos");
    for (let i = 1; i <= 5; i++) await upload(t, { "x-sequence-id": id, "x-frame-index": String(i), "x-frame-count": "5" });
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", sign: "Hello" });
  });

  test("stale triggers are not handed out; poll needs device id and token", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.signCamera.requestCapture, {});
    vi.advanceTimersByTime(25_000);
    expect((await t.fetch("/api/camera-trigger", { headers: { "x-device-id": "teddy-001" } })).status).toBe(204);
    expect((await t.fetch("/api/camera-trigger")).status).toBe(400);
    process.env.CAMERA_UPLOAD_TOKEN = "cam-token";
    expect((await t.fetch("/api/camera-trigger", { headers: { "x-device-id": "teddy-001" } })).status).toBe(401);
  });

  test("no photos at all -> clear failure message", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.signCamera.requestCapture, {});
    await settle(t);
    const c = await capture(t, id);
    expect(c.status).toBe("failed");
    expect(c.error).toMatch(/no photos arrived/);
  });

  test("no sign recognised -> reason saved, nothing spoken", async () => {
    serviceReply = { sign: null, confidence: 0, votes: 0, framesWithHand: 0, reason: "no hand found in any photo", perFrame: [] };
    const t = convexTest(schema, modules);
    for (let i = 1; i <= 2; i++) await upload(t, { "x-frame-index": String(i), "x-frame-count": "2" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c).toMatchObject({ status: "done", reason: "no hand found in any photo" });
    expect(c.sign).toBeUndefined();
    expect(c.speechCommandId).toBeUndefined();
  });

  test("sign service not configured -> clear failure message", async () => {
    delete process.env.SIGN_SERVICE_URL;
    const t = convexTest(schema, modules);
    await upload(t, { "x-frame-index": "1", "x-frame-count": "1" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c.status).toBe("failed");
    expect(c.error).toMatch(/SIGN_SERVICE_URL/);
  });

  test("a second Read sign while one is running reuses it", async () => {
    const t = convexTest(schema, modules);
    const a = await t.mutation(api.signCamera.requestCapture, {});
    const b = await t.mutation(api.signCamera.requestCapture, {});
    expect(b).toBe(a);
  });
});

describe("POST /api/camera-snapshot validation", () => {
  test("rejects non-JPEG bodies and missing device id", async () => {
    const t = convexTest(schema, modules);
    expect((await upload(t, {}, new TextEncoder().encode("hello".repeat(50)))).status).toBe(415);
    const noDevice = await t.fetch("/api/camera-snapshot", { method: "POST", body: JPEG });
    expect(noDevice.status).toBe(400);
  });

  test("duplicate frame index is rejected", async () => {
    const t = convexTest(schema, modules);
    await upload(t, { "x-frame-index": "1", "x-frame-count": "5" });
    expect((await upload(t, { "x-frame-index": "1", "x-frame-count": "5" })).status).toBe(409);
  });

  test("upload token is enforced when configured", async () => {
    process.env.CAMERA_UPLOAD_TOKEN = "cam-token";
    const t = convexTest(schema, modules);
    expect((await upload(t, {})).status).toBe(401);
    expect((await upload(t, { "x-upload-token": "cam-token" })).status).toBe(200);
  });
});
