import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { queueSpeech } from "./speaker";

// Sign reading with the teddy's ESP32-CAM:
//
//   app "Read sign" -> requestCapture -> the camera picks the trigger up by polling
//     GET /api/camera-trigger (claimTrigger), and/or via MQTT (signCameraNode.publishTrigger, best effort)
//   ESP32-CAM takes N photos -> POST /api/camera-snapshot (one JPEG each) -> addFrame
//   all photos in (or timeout) -> recognize -> Python sign service (SIGN_SERVICE_URL)
//   sign recognised -> queueSpeech -> the teddy's speaker says it
//
// Environment variables:
//   SIGN_SERVICE_URL     e.g. https://sign-recognizer-xxxx.a.run.app (required)
//   SIGN_SERVICE_TOKEN   shared secret, same value as on the service (required)
//   CAMERA_UPLOAD_TOKEN  optional; when set the camera must send it as x-upload-token
//   CAMERA_MQTT_URL / CAMERA_MQTT_TOPIC  see signCameraNode.ts

export const DEFAULT_FRAMES = 5;
export const DEFAULT_INTERVAL_MS = 400;
export const MAX_FRAMES = 10;
const OPEN_STATUSES = ["triggering", "waiting_photos", "collecting"];
// Photos without a sequence id join an open capture from the same camera this recent
const ADOPT_WINDOW_MS = 60_000;
// The camera opens a new HTTPS connection per photo (~1.5-3 s each on a hotspot),
// so photos arrive much more slowly than interval_ms alone suggests.
const PER_PHOTO_UPLOAD_MS = 4_000;
// After the last photo is expected, wait this long for stragglers before recognising
const STRAGGLER_GRACE_MS = 8_000;
// If the camera sends nothing at all after a trigger, give up after this long
const NO_PHOTOS_TIMEOUT_MS = 30_000;

const isOpen = (c: Doc<"sign_captures">) => OPEN_STATUSES.includes(c.status);

// ─── app ─────────────────────────────────────────────────────────────────────

export const requestCapture = mutation({
  args: {
    frames: v.optional(v.number()),
    intervalMs: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const latest = await ctx.db.query("sign_captures").withIndex("by_createdAt").order("desc").first();
    if (latest && isOpen(latest) && now - latest.createdAt < 30_000) {
      return latest._id; // one sequence at a time; the camera ignores triggers while busy
    }
    const requestedFrames = Math.min(MAX_FRAMES, Math.max(1, Math.round(args.frames ?? DEFAULT_FRAMES)));
    const intervalMs = Math.min(10_000, Math.max(200, Math.round(args.intervalMs ?? DEFAULT_INTERVAL_MS)));
    const id = await ctx.db.insert("sign_captures", {
      deviceId: "teddy-001",
      source: "app",
      status: "triggering",
      requestedFrames,
      intervalMs,
      frames: [],
      createdAt: now,
    });
    await ctx.scheduler.runAfter(0, internal.signCameraNode.publishTrigger, {
      captureId: id,
      count: requestedFrames,
      intervalMs,
    });
    await ctx.scheduler.runAfter(NO_PHOTOS_TIMEOUT_MS, internal.signCamera.finalize, {
      captureId: id,
      onlyIfNoPhotos: true, // once photos arrive, the first photo's timer takes over
    });
    return id;
  },
});

export const recentCaptures = query({
  args: {},
  handler: async (ctx) => {
    const captures = await ctx.db.query("sign_captures").withIndex("by_createdAt").order("desc").take(10);
    return await Promise.all(
      captures.map(async (c) => ({
        ...c,
        frameUrls: await Promise.all(
          [...c.frames].sort((a, b) => a.index - b.index).map((f) => ctx.storage.getUrl(f.storageId)),
        ),
      })),
    );
  },
});

// ─── trigger bookkeeping ─────────────────────────────────────────────────────

// MQTT result. A failed publish is only recorded: the camera can still pick the
// trigger up with GET /api/camera-trigger.
export const markTriggered = internalMutation({
  args: { captureId: v.id("sign_captures"), error: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || capture.status !== "triggering") return;
    if (args.error) {
      await ctx.db.patch(args.captureId, { triggerError: args.error });
    } else {
      await ctx.db.patch(args.captureId, { status: "waiting_photos", triggeredAt: Date.now() });
    }
  },
});

// Triggers older than this are not handed to a polling camera (the user has moved on)
const TRIGGER_FRESH_MS = 20_000;

// GET /api/camera-trigger: the camera polls this every ~1 s. Returns the pending
// trigger once (same payload as the MQTT message) or null.
export const claimTrigger = internalMutation({
  args: { deviceId: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const capture = await ctx.db
      .query("sign_captures")
      .withIndex("by_deviceId_and_createdAt", (q) => q.eq("deviceId", args.deviceId))
      .order("desc")
      .first();
    if (
      !capture ||
      capture.source !== "app" ||
      capture.pickedUpAt !== undefined ||
      capture.frames.length > 0 ||
      !isOpen(capture) ||
      now - capture.createdAt > TRIGGER_FRESH_MS
    ) {
      return null;
    }
    await ctx.db.patch(capture._id, {
      pickedUpAt: now,
      status: "waiting_photos",
      triggeredAt: capture.triggeredAt ?? now,
    });
    return {
      type: "capture_image_sequence",
      count: capture.requestedFrames,
      interval_ms: capture.intervalMs,
      sequence_id: capture._id,
    };
  },
});

// ─── photos from the camera ──────────────────────────────────────────────────

export const addFrame = internalMutation({
  args: {
    deviceId: v.string(),
    storageId: v.id("_storage"),
    size: v.number(),
    sequenceId: v.optional(v.string()),
    index: v.optional(v.number()),
    total: v.optional(v.number()),
  },
  handler: async (ctx, args): Promise<{ captureId: Id<"sign_captures">; frame: number; complete: boolean } | null> => {
    const now = Date.now();
    let capture: Doc<"sign_captures"> | null = null;

    if (args.sequenceId) {
      const id = ctx.db.normalizeId("sign_captures", args.sequenceId);
      capture = id ? await ctx.db.get(id) : null;
      if (!capture || !isOpen(capture)) return null; // unknown or already finished sequence
    } else {
      // Older firmware sends no sequence id: join the camera's open capture, if recent
      const recent = await ctx.db
        .query("sign_captures")
        .withIndex("by_deviceId_and_createdAt", (q) => q.eq("deviceId", args.deviceId))
        .order("desc")
        .first();
      if (recent && isOpen(recent) && now - recent.createdAt < ADOPT_WINDOW_MS) capture = recent;
    }

    if (!capture) {
      // Photos the app didn't ask for (e.g. triggered from MQTT directly): start a capture for them
      const requestedFrames = Math.min(MAX_FRAMES, Math.max(1, Math.round(args.total ?? DEFAULT_FRAMES)));
      const id = await ctx.db.insert("sign_captures", {
        deviceId: args.deviceId,
        source: "camera",
        status: "collecting",
        requestedFrames,
        intervalMs: 0,
        frames: [],
        createdAt: now,
      });
      capture = (await ctx.db.get(id))!;
    }

    if (capture.frames.length >= MAX_FRAMES) return null;
    const index = Math.round(args.index ?? capture.frames.length + 1);
    if (capture.frames.some((f) => f.index === index)) return null; // duplicate retry
    const frames = [...capture.frames, { storageId: args.storageId, index, size: args.size, receivedAt: now }];
    const requestedFrames =
      args.total !== undefined ? Math.min(MAX_FRAMES, Math.max(1, Math.round(args.total))) : capture.requestedFrames;
    const complete = frames.length >= requestedFrames;

    await ctx.db.patch(capture._id, {
      frames,
      requestedFrames,
      status: complete ? "recognizing" : "collecting",
      firstFrameAt: capture.firstFrameAt ?? now,
      deviceId: args.deviceId,
    });

    if (complete) {
      await ctx.scheduler.runAfter(0, internal.signCamera.recognize, { captureId: capture._id });
    } else if (capture.firstFrameAt === undefined) {
      // First photo: don't wait forever for the rest
      const remaining = requestedFrames - frames.length;
      const perPhoto = (capture.intervalMs || 1000) + PER_PHOTO_UPLOAD_MS;
      await ctx.scheduler.runAfter(remaining * perPhoto + STRAGGLER_GRACE_MS, internal.signCamera.finalize, {
        captureId: capture._id,
      });
    }
    return { captureId: capture._id, frame: index, complete };
  },
});

// Timeout: recognise with the photos that arrived, or fail if none did.
export const finalize = internalMutation({
  args: { captureId: v.id("sign_captures"), onlyIfNoPhotos: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || !isOpen(capture)) return;
    if (args.onlyIfNoPhotos && capture.frames.length > 0) return;
    if (capture.frames.length === 0) {
      await ctx.db.patch(capture._id, {
        status: "failed",
        error:
          capture.status === "triggering"
            ? "The camera did not pick up the request (is it powered on and connected to Wi-Fi?)"
            : "The camera got the request but no photos arrived",
        finishedAt: Date.now(),
      });
      return;
    }
    await ctx.db.patch(capture._id, { status: "recognizing" });
    await ctx.scheduler.runAfter(0, internal.signCamera.recognize, { captureId: capture._id });
  },
});

// ─── recognition ─────────────────────────────────────────────────────────────

export const getForRecognition = internalQuery({
  args: { captureId: v.id("sign_captures") },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || capture.status !== "recognizing") return null;
    const frames = [...capture.frames].sort((a, b) => a.index - b.index);
    const urls = await Promise.all(frames.map((f) => ctx.storage.getUrl(f.storageId)));
    return { urls: urls.filter((u): u is string => u !== null) };
  },
});

const serviceResult = v.object({
  sign: v.optional(v.string()),
  mlName: v.optional(v.string()),
  confidence: v.number(),
  votes: v.number(),
  framesWithHand: v.number(),
  reason: v.optional(v.string()),
  perFrame: v.array(v.object({ handFound: v.boolean(), sign: v.optional(v.string()), confidence: v.number() })),
});

export const recognize = internalAction({
  args: { captureId: v.id("sign_captures") },
  handler: async (ctx, args): Promise<null> => {
    const job: { urls: string[] } | null = await ctx.runQuery(internal.signCamera.getForRecognition, args);
    if (!job) return null;
    const fail = async (error: string): Promise<null> => {
      await ctx.runMutation(internal.signCamera.saveResult, { ...args, error });
      return null;
    };

    const url = process.env.SIGN_SERVICE_URL;
    const token = process.env.SIGN_SERVICE_TOKEN;
    if (!url || !token) return await fail("Convex env vars SIGN_SERVICE_URL and SIGN_SERVICE_TOKEN must be set");
    if (job.urls.length === 0) return await fail("No photos could be read");

    let body: Record<string, unknown>;
    try {
      // Generous timeout: a scaled-to-zero service may need ~30 s to start
      const res: Response = await fetch(`${url.replace(/\/$/, "")}/recognize`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ frames: job.urls.map((u: string) => ({ url: u })) }),
        signal: AbortSignal.timeout(90_000),
      });
      if (!res.ok) return await fail(`Sign service HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      body = (await res.json()) as Record<string, unknown>;
    } catch (e) {
      return await fail(`Sign service unreachable: ${e instanceof Error ? e.message : String(e)}`);
    }

    const str = (x: unknown) => (typeof x === "string" && x ? x : undefined);
    const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
    const perFrame = Array.isArray(body.perFrame) ? body.perFrame : [];
    await ctx.runMutation(internal.signCamera.saveResult, {
      ...args,
      result: {
        sign: str(body.sign),
        mlName: str(body.mlName),
        confidence: num(body.confidence),
        votes: num(body.votes),
        framesWithHand: num(body.framesWithHand),
        reason: str(body.reason),
        perFrame: perFrame.slice(0, MAX_FRAMES).map((f: Record<string, unknown>) => ({
          handFound: f?.handFound === true,
          sign: str(f?.sign),
          confidence: num(f?.confidence),
        })),
      },
    });
    return null;
  },
});

export const saveResult = internalMutation({
  args: {
    captureId: v.id("sign_captures"),
    result: v.optional(serviceResult),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || capture.status !== "recognizing") return;
    const finishedAt = Date.now();
    if (args.error || !args.result) {
      await ctx.db.patch(capture._id, { status: "failed", error: args.error ?? "No result", finishedAt });
      return;
    }
    const { result } = args;
    // Sign -> text -> speech: the teddy says the recognised sign
    const speechCommandId = result.sign ? await queueSpeech(ctx, { text: result.sign }) : undefined;
    await ctx.db.patch(capture._id, { ...result, status: "done", finishedAt, speechCommandId });
  },
});
