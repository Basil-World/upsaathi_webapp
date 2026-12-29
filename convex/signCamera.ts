import { action, internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { queueSpeech } from "./speaker";
import { loadSignSet, storeSamples } from "./signs";
import { SignClassifier, type SignExample } from "./signClassifier";
import { getOwn, requireScope, vScope, type Scope } from "./access";
import { NOT_RECOGNISED_SPEECH } from "./phrases";
import { languageOf, localize } from "./language";
import { STARTER_ASPECT, STARTER_SIGNS } from "./signTemplates";

// Sign reading with the teddy's ESP32-CAM:
//
//   app "Read sign" -> requestCapture -> the camera picks the trigger up by polling
//     GET /api/camera-trigger (claimTrigger), and/or via MQTT (signCameraNode.publishTrigger, best effort)
//   ESP32-CAM takes N photos -> POST /api/camera-snapshot (one JPEG each) -> addFrame
//   all photos in (or timeout) -> recognition, phone first:
//     a phone with the app open claims the photos (claimReading), finds the hand points
//     with MediaPipe and sends them back (submitReading); Convex matches them against
//     the sign set from signs.ts (signClassifier.ts). If no phone claims within
//     PHONE_CLAIM_MS, or the phone doesn't finish, `recognize` falls back to the
//     Python sign service (SIGN_SERVICE_URL) with the same sign set.
//   sign recognised -> queueSpeech -> the teddy's speaker says the sign's text
//
// Teaching (requestCapture with teachSignId): the photos' hand points are stored as
// new examples of that sign instead of being recognised.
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
// Photos are in: how long a phone has to claim them before the Python service is used
export const PHONE_CLAIM_MS = 10_000;
// A phone that claimed the photos has this long to send the hand points back
export const PHONE_WORK_MS = 30_000;
const NO_ENGINE_ERROR =
  "Keep the Upsaathi app open on a phone to read signs (or set up the sign service)";

// Below this the teddy says it couldn't read the sign instead of guessing
export const MIN_SPEAK_CONFIDENCE = 0.15;
export { NOT_RECOGNISED_SPEECH };
const TEACH_FRAMES = 10;

// Each sequence costs photo storage and speech, so nobody can start them without end
export const LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const MAX_READINGS = 20;
export const MAX_TEACHINGS = 40; // teaching a few signs takes many short recordings

async function tooManyCaptures(ctx: MutationCtx, scope: Scope, teaching: boolean, now: number) {
  const recent = await ctx.db
    .query("sign_captures")
    .withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope).gt("createdAt", now - LIMIT_WINDOW_MS))
    .take(MAX_READINGS + MAX_TEACHINGS);
  return recent.filter((c) => (c.teachSignId !== undefined) === teaching).length >= (teaching ? MAX_TEACHINGS : MAX_READINGS);
}

const isOpen = (c: Doc<"sign_captures">) => OPEN_STATUSES.includes(c.status);

// ─── app ─────────────────────────────────────────────────────────────────────

export const requestCapture = mutation({
  args: {
    frames: v.optional(v.number()),
    intervalMs: v.optional(v.number()),
    teachSignId: v.optional(v.id("sign_classes")), // take photos to teach this sign
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const scope = await requireScope(ctx);
    if (args.teachSignId && !(await getOwn(ctx, scope, args.teachSignId))) throw new Error("Sign not found");
    const latest = await ctx.db.query("sign_captures").withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope)).order("desc").first();
    if (latest && isOpen(latest) && now - latest.createdAt < 30_000) {
      if ((latest.teachSignId ?? null) !== (args.teachSignId ?? null)) {
        throw new Error("The camera is busy with another request, try again in a few seconds");
      }
      return latest._id; // one sequence at a time; the camera ignores triggers while busy
    }
    if (await tooManyCaptures(ctx, scope, args.teachSignId !== undefined, now)) {
      throw new Error(args.teachSignId ? "That was a lot of recordings. Try again in a few minutes." : "That was a lot of signs. Try again in a few minutes.");
    }
    const defaultFrames = args.teachSignId ? TEACH_FRAMES : DEFAULT_FRAMES;
    const requestedFrames = Math.min(MAX_FRAMES, Math.max(1, Math.round(args.frames ?? defaultFrames)));
    const intervalMs = Math.min(10_000, Math.max(200, Math.round(args.intervalMs ?? DEFAULT_INTERVAL_MS)));
    const id = await ctx.db.insert("sign_captures", {
      teddy: scope,
      deviceId: "teddy-001",
      source: "app",
      status: "triggering",
      requestedFrames,
      intervalMs,
      frames: [],
      createdAt: now,
      teachSignId: args.teachSignId,
    });
    // The message goes to one shared address, so it is only for the first teddy. Others poll.
    if (scope === undefined) await ctx.scheduler.runAfter(0, internal.signCameraNode.publishTrigger, { captureId: id, count: requestedFrames, intervalMs });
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
    const scope = await requireScope(ctx);
    const captures = await ctx.db.query("sign_captures").withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope)).order("desc").take(10);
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

// Devices page: is the sign service configured, and how did the camera get its last request?
export const pipelineStatus = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const recent = await ctx.db.query("sign_captures").withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope)).order("desc").take(20);
    const last = recent.find((c) => c.source === "app");
    return {
      signServiceConfigured: Boolean(process.env.SIGN_SERVICE_URL && process.env.SIGN_SERVICE_TOKEN),
      lastRequest: last
        ? {
            createdAt: last.createdAt,
            status: last.status,
            pickedUpAt: last.pickedUpAt ?? null, // camera fetched it over HTTPS
            mqttPublishedAt: last.triggeredAt && !last.pickedUpAt ? last.triggeredAt : null,
            mqttError: last.triggerError ?? null,
            photos: last.frames.length,
            error: last.error ?? null,
          }
        : null,
    };
  },
});

// Devices page "Test" for the sign service: calls its /health endpoint.
export const checkSignService = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean; detail: string }> => {
    await ctx.runQuery(internal.access.check, {});
    const url = process.env.SIGN_SERVICE_URL;
    if (!url || !process.env.SIGN_SERVICE_TOKEN) {
      return { ok: false, detail: "Not set up: SIGN_SERVICE_URL and SIGN_SERVICE_TOKEN are missing in Convex" };
    }
    const started = Date.now();
    try {
      const res = await fetch(`${url.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) return { ok: false, detail: `Sign service answered HTTP ${res.status}` };
      const body = (await res.json()) as { signs?: unknown[] };
      const signs = Array.isArray(body.signs) ? body.signs.length : 0;
      return { ok: true, detail: `Online · ${signs} built-in signs · ${Date.now() - started} ms` };
    } catch (e) {
      return { ok: false, detail: `Unreachable: ${e instanceof Error ? e.message : String(e)}` };
    }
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
  args: { teddy: vScope, deviceId: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const capture = await ctx.db
      .query("sign_captures")
      .withIndex("by_teddy_and_deviceId_and_createdAt", (q) => q.eq("teddy", args.teddy).eq("deviceId", args.deviceId))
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
    teddy: vScope,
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
      capture = id ? await getOwn(ctx, args.teddy, id) : null;
      if (!capture || !isOpen(capture)) return null; // unknown or already finished sequence
    } else {
      // Older firmware sends no sequence id: join the camera's open capture, if recent
      const recent = await ctx.db
        .query("sign_captures")
        .withIndex("by_teddy_and_deviceId_and_createdAt", (q) => q.eq("teddy", args.teddy).eq("deviceId", args.deviceId))
        .order("desc")
        .first();
      if (recent && isOpen(recent) && now - recent.createdAt < ADOPT_WINDOW_MS) capture = recent;
    }

    if (!capture) {
      if (await tooManyCaptures(ctx, args.teddy, false, now)) return null;
      // Photos the app didn't ask for (e.g. triggered from MQTT directly): start a capture for them
      const requestedFrames = Math.min(MAX_FRAMES, Math.max(1, Math.round(args.total ?? DEFAULT_FRAMES)));
      const id = await ctx.db.insert("sign_captures", {
        teddy: args.teddy,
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
      await ctx.scheduler.runAfter(PHONE_CLAIM_MS, internal.signCamera.recognize, { captureId: capture._id });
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
    await ctx.scheduler.runAfter(PHONE_CLAIM_MS, internal.signCamera.recognize, { captureId: capture._id });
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
    return {
      teddy: capture.teddy,
      urls: urls.filter((u): u is string => u !== null),
      teachSignId: capture.teachSignId ?? null,
      phoneClaimedAt: capture.phoneClaimedAt ?? null,
    };
  },
});

const serviceResult = v.object({
  sign: v.optional(v.string()),
  mlName: v.optional(v.string()),
  speak: v.optional(v.string()),
  confidence: v.number(),
  votes: v.number(),
  framesWithHand: v.number(),
  reason: v.optional(v.string()),
  perFrame: v.array(v.object({ handFound: v.boolean(), sign: v.optional(v.string()), confidence: v.number() })),
});

async function callService(path: string, body: unknown): Promise<Record<string, unknown>> {
  const url = process.env.SIGN_SERVICE_URL;
  const token = process.env.SIGN_SERVICE_TOKEN;
  if (!url || !token) throw new Error("Convex env vars SIGN_SERVICE_URL and SIGN_SERVICE_TOKEN must be set");
  let res: Response;
  try {
    // Generous timeout: a scaled-to-zero service may need ~30 s to start
    res = await fetch(`${url.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    throw new Error(`Sign service unreachable: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!res.ok) throw new Error(`Sign service HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as Record<string, unknown>;
}

export const recognize = internalAction({
  args: { captureId: v.id("sign_captures") },
  handler: async (ctx, args): Promise<null> => {
    const job: { teddy?: Id<"teddies">; urls: string[]; teachSignId: Id<"sign_classes"> | null; phoneClaimedAt: number | null } | null =
      await ctx.runQuery(internal.signCamera.getForRecognition, args);
    if (!job) return null; // a phone already read it
    if (job.phoneClaimedAt !== null) {
      // A phone is working on it: give it until PHONE_WORK_MS, then take over
      const wait = job.phoneClaimedAt + PHONE_WORK_MS - Date.now();
      if (wait > 0) {
        await ctx.scheduler.runAfter(wait + 500, internal.signCamera.recognize, args);
        return null;
      }
    }
    const fail = async (error: string): Promise<null> => {
      await ctx.runMutation(internal.signCamera.saveResult, { ...args, error });
      return null;
    };
    if (job.urls.length === 0) return await fail("No photos could be read");
    if (!process.env.SIGN_SERVICE_URL || !process.env.SIGN_SERVICE_TOKEN) return await fail(NO_ENGINE_ERROR);
    const frames = job.urls.map((u: string) => ({ url: u }));

    try {
      if (job.teachSignId) {
        // Teaching: keep the hand points of every photo that shows a hand
        const body = await callService("/landmarks", { frames });
        const found = (Array.isArray(body.frames) ? body.frames : []) as Record<string, unknown>[];
        const samples = found
          .filter((f) => f?.handFound === true && Array.isArray(f.landmarks) && typeof f.aspect === "number")
          .map((f) => ({
            landmarks: (f.landmarks as { x: number; y: number }[]).map((p) => ({ x: Number(p.x), y: Number(p.y) })),
            aspect: f.aspect as number,
          }));
        await ctx.runMutation(internal.signCamera.saveTaught, {
          captureId: args.captureId,
          signId: job.teachSignId,
          samples,
          photos: found.length,
        });
        return null;
      }

      const signs = await ctx.runQuery(internal.signs.getSignSet, { teddy: job.teddy });
      // No signs taught yet -> the service falls back to its bundled starter signs
      const body = await callService("/recognize", signs.length ? { frames, signs } : { frames });
      const str = (x: unknown) => (typeof x === "string" && x ? x : undefined);
      const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
      const perFrame = Array.isArray(body.perFrame) ? body.perFrame : [];
      await ctx.runMutation(internal.signCamera.saveResult, {
        ...args,
        result: {
          sign: str(body.sign),
          mlName: str(body.mlName),
          speak: str(body.speak),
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
    } catch (e) {
      return await fail(e instanceof Error ? e.message : String(e));
    }
    return null;
  },
});

type Sample = { landmarks: { x: number; y: number }[]; aspect: number };

async function applyTaught(ctx: MutationCtx, capture: Doc<"sign_captures">, signId: Id<"sign_classes">, samples: Sample[], engine: string) {
  const finishedAt = Date.now();
  if (!(await ctx.db.get(signId))) {
    await ctx.db.patch(capture._id, { status: "failed", error: "The sign was deleted", finishedAt });
    return;
  }
  const stored = await storeSamples(ctx, signId, samples, "teddy", capture._id);
  await ctx.db.patch(capture._id, {
    status: "done",
    finishedAt,
    engine,
    taughtSamples: stored,
    framesWithHand: samples.length,
    reason:
      samples.length === 0
        ? "no hand found in any photo"
        : stored === 0
          ? "this sign already has the maximum number of examples"
          : undefined,
  });
}

export const saveTaught = internalMutation({
  args: {
    captureId: v.id("sign_captures"),
    signId: v.id("sign_classes"),
    samples: v.array(v.object({ landmarks: v.array(v.object({ x: v.number(), y: v.number() })), aspect: v.number() })),
    photos: v.number(),
  },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || capture.status !== "recognizing") return;
    await applyTaught(ctx, capture, args.signId, args.samples, "service");
  },
});

type ReadingResult = {
  sign?: string;
  mlName?: string;
  speak?: string;
  confidence: number;
  votes: number;
  framesWithHand: number;
  reason?: string;
  perFrame: { handFound: boolean; sign?: string; confidence: number }[];
};

async function finishResult(ctx: MutationCtx, capture: Doc<"sign_captures">, input: ReadingResult, engine: string) {
  const finishedAt = Date.now();
  const { speak, ...result } = input;
  // Sign -> text -> speech: the teddy says the sign's text, or that it couldn't read it
  const confident = result.sign !== undefined && result.confidence >= MIN_SPEAK_CONFIDENCE;
  if (result.sign && !confident) {
    result.reason = `not sure it was "${result.sign}" (${Math.round(result.confidence * 100)}%)`;
  }
  const spoken = localize(confident ? (speak ?? result.sign!) : NOT_RECOGNISED_SPEECH, await languageOf(ctx, capture.teddy));
  const speechCommandId = await queueSpeech(ctx, capture.teddy, { text: spoken, keep: true });
  await ctx.db.patch(capture._id, {
    ...result,
    sign: confident ? result.sign : undefined,
    status: "done",
    finishedAt,
    engine,
    speechCommandId,
    spoken,
  });
}

export const saveResult = internalMutation({
  args: {
    captureId: v.id("sign_captures"),
    result: v.optional(serviceResult),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const capture = await ctx.db.get(args.captureId);
    if (!capture || capture.status !== "recognizing") return;
    if (args.error || !args.result) {
      await ctx.db.patch(capture._id, { status: "failed", error: args.error ?? "No result", finishedAt: Date.now() });
      return;
    }
    await finishResult(ctx, capture, args.result, "service");
  },
});

// ─── phone-side recognition ──────────────────────────────────────────────────
// The app (src/components/SignPhoneWorker.tsx) watches pendingForPhone; the first
// phone to claimReading downloads the photos, runs MediaPipe, and calls submitReading.

export const pendingForPhone = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const recent = await ctx.db.query("sign_captures").withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope)).order("desc").take(3);
    const now = Date.now();
    const job = recent.find(
      (c) => c.status === "recognizing" && c.phoneClaimedAt === undefined && c.phoneError === undefined && now - (c.firstFrameAt ?? c.createdAt) < 5 * 60_000,
    );
    return job ? { captureId: job._id } : null;
  },
});

export const claimReading = mutation({
  args: { captureId: v.id("sign_captures"), clientId: v.string() },
  handler: async (ctx, args) => {
    const capture = await getOwn(ctx, await requireScope(ctx), args.captureId);
    if (!capture || capture.status !== "recognizing" || capture.phoneClaimedAt !== undefined || capture.phoneError !== undefined) return null;
    await ctx.db.patch(capture._id, { phoneClaimedAt: Date.now(), phoneClaimedBy: args.clientId });
    const frames = [...capture.frames].sort((a, b) => a.index - b.index);
    const urls = await Promise.all(frames.map((f) => ctx.storage.getUrl(f.storageId)));
    return { urls: urls.filter((u): u is string => u !== null), teaching: capture.teachSignId !== undefined };
  },
});

const photoInput = v.object({
  landmarks: v.optional(v.array(v.object({ x: v.number(), y: v.number() }))), // none: no hand in this photo
  aspect: v.number(), // photo width / height
});

const validPhoto = (p: { landmarks?: { x: number; y: number }[]; aspect: number }): p is Sample =>
  p.landmarks?.length === 21 && p.aspect >= 0.2 && p.aspect <= 5;

const STARTER_EXAMPLES: SignExample[] = STARTER_SIGNS.flatMap((s) =>
  s.examples.map((ex) => ({
    name: s.name,
    speak: s.name,
    aspect: STARTER_ASPECT,
    landmarks: ex.map(([x, y]) => ({ x, y })),
  })),
);

export const submitReading = mutation({
  args: { captureId: v.id("sign_captures"), clientId: v.string(), photos: v.array(photoInput) },
  handler: async (ctx, args) => {
    const capture = await getOwn(ctx, await requireScope(ctx), args.captureId);
    if (!capture || capture.status !== "recognizing" || capture.phoneClaimedBy !== args.clientId) return false;
    const photos = args.photos.slice(0, MAX_FRAMES);

    if (capture.teachSignId) {
      await applyTaught(ctx, capture, capture.teachSignId, photos.filter(validPhoto), "phone");
      return true;
    }

    const set = await loadSignSet(ctx, capture.teddy);
    // No signs taught yet -> the 15 starter signs, like the service does
    const examples: SignExample[] = set.length
      ? set.flatMap((s) => s.samples.map((x) => ({ name: s.name, speak: s.speak, landmarks: x.landmarks, aspect: x.aspect })))
      : STARTER_EXAMPLES;
    const classifier = new SignClassifier(examples);
    const frames = photos.map((p) =>
      validPhoto(p) ? classifier.classify(p.landmarks, p.aspect) : { handFound: false, confidence: 0 },
    );
    const r = classifier.vote(frames);
    await finishResult(
      ctx,
      capture,
      {
        sign: r.sign,
        speak: r.speak,
        confidence: r.confidence,
        votes: r.votes,
        framesWithHand: r.framesWithHand,
        reason: r.reason,
        perFrame: r.perFrame.map((f) => ({ handFound: f.handFound, sign: f.sign, confidence: f.confidence })),
      },
      "phone",
    );
    return true;
  },
});

// The phone couldn't read the photos (MediaPipe didn't load, photos unreachable):
// hand over to the Python service straight away.
export const failReading = mutation({
  args: { captureId: v.id("sign_captures"), clientId: v.string(), error: v.string() },
  handler: async (ctx, args) => {
    const capture = await getOwn(ctx, await requireScope(ctx), args.captureId);
    if (!capture || capture.status !== "recognizing" || capture.phoneClaimedBy !== args.clientId) return;
    await ctx.db.patch(capture._id, { phoneClaimedAt: undefined, phoneError: args.error.slice(0, 300) });
    await ctx.scheduler.runAfter(0, internal.signCamera.recognize, { captureId: capture._id });
  },
});
