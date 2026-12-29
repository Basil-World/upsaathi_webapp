/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { readFileSync } from "node:fs";
import { NOT_RECOGNISED_SPEECH } from "./signCamera";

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

const HAND = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + i * 0.01, y: 0.5 - i * 0.01 }));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(200).fill(7)]);
let serviceCalls: { frames: { url: string }[]; signs?: { name: string; speak: string; samples: unknown[] }[] }[] = [];
let landmarkCalls = 0;
let serviceReply: Record<string, unknown> = {};

beforeEach(() => {
  vi.useFakeTimers();
  triggers.length = 0;
  serviceCalls = [];
  landmarkCalls = 0;
  serviceReply = { sign: "Hello", mlName: "Hello", confidence: 0.82, votes: 4, framesWithHand: 5, reason: null,
    perFrame: [{ handFound: true, sign: "Hello", confidence: 0.8 }] };
  process.env.SIGN_SERVICE_URL = "https://signs.example.test";
  process.env.SIGN_SERVICE_TOKEN = "secret";
  delete process.env.CAMERA_UPLOAD_TOKEN;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url) === "https://signs.example.test/landmarks") {
      landmarkCalls++;
      const frames = JSON.parse(String(init?.body)).frames as unknown[];
      // every photo but the last shows a hand
      return new Response(JSON.stringify({ frames: frames.map((_, i) =>
        i < frames.length - 1 ? { handFound: true, aspect: 4 / 3, landmarks: HAND } : { handFound: false }) }));
    }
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

  test("no sign recognised -> reason saved, the teddy says it couldn't read it", async () => {
    serviceReply = { sign: null, confidence: 0, votes: 0, framesWithHand: 0, reason: "no hand found in any photo", perFrame: [] };
    const t = convexTest(schema, modules);
    for (let i = 1; i <= 2; i++) await upload(t, { "x-frame-index": String(i), "x-frame-count": "2" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c).toMatchObject({ status: "done", reason: "no hand found in any photo" });
    expect(c.sign).toBeUndefined();
    expect(c.spoken).toMatch(/couldn't read/);
  });

  test("low confidence is not spoken as the sign", async () => {
    serviceReply = { ...serviceReply, sign: "three", confidence: 0.12 };
    const t = convexTest(schema, modules);
    await upload(t, { "x-frame-index": "1", "x-frame-count": "1" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c.sign).toBeUndefined();
    expect(c.reason).toMatch(/not sure it was "three"/);
    expect(c.spoken).toMatch(/couldn't read/);
  });

  test("sign service not configured -> clear failure message", async () => {
    delete process.env.SIGN_SERVICE_URL;
    const t = convexTest(schema, modules);
    await upload(t, { "x-frame-index": "1", "x-frame-count": "1" });
    await settle(t);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c.status).toBe("failed");
    expect(c.error).toContain("Keep the Upsaathi app open");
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

describe("Custom signs", () => {
  test("taught signs are sent to the service and their text is spoken", async () => {
    const t = convexTest(schema, modules);
    const water = await t.mutation(api.signs.createSign, { name: " Water ", speak: "I want water" });
    await expect(t.mutation(api.signs.createSign, { name: "water" })).rejects.toThrow(/already exists/);
    await t.mutation(api.signs.addPhoneSamples, { signId: water, samples: [{ landmarks: HAND, aspect: 16 / 9 }] });
    await t.mutation(api.signs.createSign, { name: "Empty" }); // no examples -> not sent
    serviceReply = { ...serviceReply, sign: "Water", speak: "I want water", confidence: 0.7 };

    await upload(t, { "x-frame-index": "1", "x-frame-count": "1" });
    await settle(t);
    expect(serviceCalls[0].signs).toEqual([{ name: "Water", speak: "I want water", samples: [{ landmarks: HAND, aspect: 16 / 9 }] }]);
    const [c] = await t.query(api.signCamera.recentCaptures, {});
    expect(c).toMatchObject({ sign: "Water", spoken: "I want water" });
    expect((await t.query(api.health.getCommand, { id: c.speechCommandId! }))?.payload).toBe("I want water");
  });

  test("teaching with the teddy camera stores the photos' hand points", async () => {
    const t = convexTest(schema, modules);
    const hi = await t.mutation(api.signs.createSign, { name: "Hi" });
    const id = await t.mutation(api.signCamera.requestCapture, { teachSignId: hi });
    const poll = await t.fetch("/api/camera-trigger", { headers: { "x-device-id": "teddy-001" } });
    expect((await poll.json()).count).toBe(10);
    for (let i = 1; i <= 10; i++) await upload(t, { "x-sequence-id": id, "x-frame-index": String(i), "x-frame-count": "10" });
    await settle(t);
    expect(landmarkCalls).toBe(1);
    expect(serviceCalls).toHaveLength(0); // nothing recognised, nothing spoken
    expect(await capture(t, id)).toMatchObject({ status: "done", taughtSamples: 9 });
    const [sign] = await t.query(api.signs.listSigns, {});
    expect(sign).toMatchObject({ name: "Hi", sampleCount: 9 });
  });

  test("a different request while the camera is busy is refused", async () => {
    const t = convexTest(schema, modules);
    const hi = await t.mutation(api.signs.createSign, { name: "Hi" });
    await t.mutation(api.signCamera.requestCapture, {});
    await expect(t.mutation(api.signCamera.requestCapture, { teachSignId: hi })).rejects.toThrow(/busy/);
  });

  test("starter signs import once; delete removes examples", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(api.signs.importStarterSigns, {})).toBe(15);
    await expect(t.mutation(api.signs.importStarterSigns, {})).rejects.toThrow(/already exist/);
    const signs = await t.query(api.signs.listSigns, {});
    expect(signs).toHaveLength(15);
    expect(signs.find((s) => s.name === "Thank You")?.sampleCount).toBe(2);
    await t.mutation(api.signs.deleteSign, { signId: signs[0]._id });
    expect(await t.query(api.signs.listSigns, {})).toHaveLength(14);
    const left = await t.run((ctx) => ctx.db.query("sign_samples").collect());
    expect(left).toHaveLength(15);
  });

  test("invalid phone examples are rejected", async () => {
    const t = convexTest(schema, modules);
    const s = await t.mutation(api.signs.createSign, { name: "X" });
    await expect(
      t.mutation(api.signs.addPhoneSamples, { signId: s, samples: [{ landmarks: HAND.slice(0, 5), aspect: 1 }] }),
    ).rejects.toThrow(/No examples stored/);
  });
});

// ─── phone-first recognition ─────────────────────────────────────────────────

describe("phone reads the photos, Python service is the fallback", () => {
  const fixture = JSON.parse(readFileSync("services/sign-recognizer/tests/esp32cam_victory_landmarks.json", "utf8")) as {
    aspect: number;
    frames: Record<string, { x: number; y: number }[]>;
  };
  const victory = Object.values(fixture.frames).map((landmarks) => ({ landmarks, aspect: fixture.aspect }));

  // 3 photos in, capture waiting for a reading
  async function readyToRead(t: ReturnType<typeof convexTest>, args: { teachSignId?: Id<"sign_classes"> } = {}) {
    const id = await t.mutation(api.signCamera.requestCapture, { frames: 3, ...args });
    for (let i = 1; i <= 3; i++) {
      await upload(t, { "x-sequence-id": id, "x-frame-index": String(i), "x-frame-count": "3" });
    }
    expect((await capture(t, id)).status).toBe("recognizing");
    return id;
  }

  test("a phone with the app open claims, reads and the teddy speaks (service not called)", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    expect(await t.query(api.signCamera.pendingForPhone, {})).toEqual({ captureId: id });

    const job = await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "phone-1" });
    expect(job?.urls).toHaveLength(3);
    expect(await t.query(api.signCamera.pendingForPhone, {})).toBeNull();
    expect(await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "phone-2" })).toBeNull();

    expect(await t.mutation(api.signCamera.submitReading, { captureId: id, clientId: "phone-1", photos: victory })).toBe(true);
    const done = await capture(t, id);
    expect(done).toMatchObject({ status: "done", sign: "victory", engine: "phone", votes: 3 });
    const speech = await t.query(api.health.getCommand, { id: done.speechCommandId! });
    expect(speech?.payload).toBe("victory");

    await settle(t); // the delayed fallback finds nothing to do
    expect(serviceCalls).toHaveLength(0);
  });

  test("only the claiming phone can submit", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "phone-1" });
    expect(await t.mutation(api.signCamera.submitReading, { captureId: id, clientId: "other", photos: victory })).toBe(false);
    expect((await capture(t, id)).status).toBe("recognizing");
  });

  test("photos with no hand are spoken as not recognised", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "p" });
    await t.mutation(api.signCamera.submitReading, { captureId: id, clientId: "p", photos: [{ aspect: 1.33 }, { aspect: 1.33 }, { aspect: 1.33 }] });
    const done = await capture(t, id);
    expect(done).toMatchObject({ status: "done", engine: "phone", reason: "no hand found in any photo", spoken: NOT_RECOGNISED_SPEECH });
    expect(done.sign).toBeUndefined();
  });

  test("custom signs taught by the user are matched on the phone path", async () => {
    const t = convexTest(schema, modules);
    const signId = await t.mutation(api.signs.createSign, { name: "Water", speak: "I want water" });
    await t.mutation(api.signs.addPhoneSamples, { signId, samples: victory });
    const id = await readyToRead(t);
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "p" });
    await t.mutation(api.signCamera.submitReading, { captureId: id, clientId: "p", photos: victory });
    const done = await capture(t, id);
    expect(done).toMatchObject({ sign: "Water", spoken: "I want water", engine: "phone" });
  });

  test("teaching through the phone path stores the examples", async () => {
    const t = convexTest(schema, modules);
    const signId = await t.mutation(api.signs.createSign, { name: "Water", speak: "water" });
    const id = await readyToRead(t, { teachSignId: signId });
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "p" });
    await t.mutation(api.signCamera.submitReading, { captureId: id, clientId: "p", photos: [...victory, { aspect: 1.33 }] });
    expect(await capture(t, id)).toMatchObject({ status: "done", engine: "phone", taughtSamples: 3, framesWithHand: 3 });
  });

  test("no phone claims it: the Python service reads it after the claim window", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", sign: "Hello", engine: "service" });
    expect(serviceCalls).toHaveLength(1);
  });

  test("a phone that claims but never answers: the service takes over after the work window", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "gone" });
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", engine: "service" });
    expect(serviceCalls).toHaveLength(1);
  });

  test("a phone that can't read the photos hands over straight away and the job isn't re-offered", async () => {
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await t.mutation(api.signCamera.claimReading, { captureId: id, clientId: "p" });
    await t.mutation(api.signCamera.failReading, { captureId: id, clientId: "p", error: "MediaPipe did not load" });
    expect(await t.query(api.signCamera.pendingForPhone, {})).toBeNull();
    await settle(t);
    expect(await capture(t, id)).toMatchObject({ status: "done", engine: "service", phoneError: "MediaPipe did not load" });
  });

  test("no phone and no service configured: fails with a clear message", async () => {
    delete process.env.SIGN_SERVICE_URL;
    const t = convexTest(schema, modules);
    const id = await readyToRead(t);
    await settle(t);
    const c = await capture(t, id);
    expect(c.status).toBe("failed");
    expect(c.error).toContain("Keep the Upsaathi app open");
  });
});
