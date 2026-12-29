import { httpRouter } from "convex/server";
import { httpAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { buildDeviceBundle } from "./deviceBundle";
import { fingerprint } from "./codes";
import type { Scope } from "./access";

const http = httpRouter();

const STATUS_TEST_PREFIX = "[STATUS TEST]";

// Which teddy is calling. A device sends its key as the header x-teddy-key (teddies.ts). Without
// one it is taken for the first teddy, whose firmware is older, unless TEDDY_KEY_REQUIRED=true.
// Returns an answer to send back instead when the key is wrong, or when the teddy's family
// deleted everything: then nothing is stored until a new family takes it.
async function teddyOf(ctx: ActionCtx, request: Request): Promise<{ teddy: Scope } | Response> {
  const headers = { "Content-Type": "application/json" };
  const key = request.headers.get("x-teddy-key")?.trim();
  const refused = () => new Response(JSON.stringify({ success: false, error: "missing or wrong x-teddy-key" }), { status: 401, headers });
  if (!key && process.env.TEDDY_KEY_REQUIRED === "true") return refused();
  const found: { teddy?: Scope; freed: boolean } | null = await ctx.runQuery(internal.teddies.forDevice, { keyHash: key ? await fingerprint(key) : undefined });
  if (!found) return refused();
  if (found.freed) return new Response(JSON.stringify({ success: true, hasCommand: false, ignored: "this teddy has no family yet" }), { status: 200, headers });
  return { teddy: found.teddy };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  console.log(`${new URL(request.url).pathname} body: ${raw.slice(0, 500)}`);
  try {
    const body: unknown = JSON.parse(raw);
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {}; // Missing or invalid JSON still counts as a detection
  }
}

// Teddy (Edge Impulse cry model): POST {"message"?: string, "confidence"?: 0..1}
http.route({
  path: "/api/cry-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await readJsonBody(request);
    const test = typeof body.message === "string" && body.message.trim().startsWith(STATUS_TEST_PREFIX);
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return test ? new Response(JSON.stringify({ success: true }), { status: 200 }) : who; // the Devices page's test has no key
    const message =
      typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 200) : "Cry detected";
    const confidence =
      typeof body.confidence === "number" && Number.isFinite(body.confidence)
        ? Math.min(1, Math.max(0, body.confidence))
        : undefined;

    const result = await ctx.runMutation(internal.alerts.recordCry, {
      teddy: who.teddy,
      message,
      confidence,
      test: test || undefined,
    });

    return new Response(JSON.stringify({ success: true, ...result }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

http.route({
  path: "/api/fall-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await readJsonBody(request);
    const test = typeof body.message === "string" && body.message.trim().startsWith(STATUS_TEST_PREFIX);
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return test ? new Response(JSON.stringify({ success: true }), { status: 200 }) : who; // the Devices page's test has no key
    const message =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 200)
        : "Fall detected by hardware!";
    const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

    await ctx.runMutation(internal.alerts.recordFall, {
      teddy: who.teddy,
      message,
      accelDeviation: num(body.accelDeviation),
      gyroMagnitude: num(body.gyroMagnitude),
      freefallDetected: typeof body.freefallDetected === "boolean" ? body.freefallDetected : undefined,
      test: test || undefined,
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

// Teddy GPS: POST {"lat": 12.97, "lng": 77.59, "accuracy"?: metres, "speed"?: km/h,
// "satellites"?: n, "deviceId"?: string}, or {"fix": false} while there is no satellite fix.
// The body is not logged: it is a child's location.
http.route({
  path: "/api/location",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const json = (body: unknown, status: number) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = await request.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ success: false, error: "body must be a JSON object" }, 400);
    }
    const positive = (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
    const deviceId =
      (typeof body.deviceId === "string" && body.deviceId.trim().slice(0, 64)) || "teddy-esp32";
    const satellites = positive(body.satellites);

    const { lat, lng } = body;
    // GPS modules report 0,0 before their first fix
    if (body.fix === false || (lat === 0 && lng === 0)) {
      await ctx.runMutation(internal.location.recordLocation, { teddy: who.teddy, deviceId, satellites });
      return json({ success: true, fix: false }, 200);
    }
    if (typeof lat !== "number" || typeof lng !== "number" || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
      return json({ success: false, error: "lat (-90..90) and lng (-180..180) must be numbers, or send fix: false" }, 400);
    }
    await ctx.runMutation(internal.location.recordLocation, {
      teddy: who.teddy,
      deviceId,
      satellites,
      position: { lat, lng, accuracyM: positive(body.accuracy), speedKmh: positive(body.speed) },
    });
    return json({ success: true, fix: true }, 200);
  }),
});

// ESP32-CAM: one JPEG per request, raw body, Content-Type: image/jpeg.
// Headers: x-device-id (required), x-sequence-id (sequence_id from the trigger),
// x-frame-index (1..N), x-frame-count (N), x-upload-token (if CAMERA_UPLOAD_TOKEN is set).
const MAX_JPEG_BYTES = 1_500_000;
const intHeader = (request: Request, name: string) => {
  const n = Number(request.headers.get(name));
  return request.headers.has(name) && Number.isInteger(n) && n > 0 ? n : undefined;
};

// The ESP32-CAM polls this (~every 1 s) instead of relying on a public MQTT broker.
//   GET /api/camera-trigger   headers: x-device-id (required), x-upload-token (if CAMERA_UPLOAD_TOKEN set)
//   200 {"type":"capture_image_sequence","count":5,"interval_ms":400,"sequence_id":"..."}  or 204
http.route({
  path: "/api/camera-trigger",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const token = process.env.CAMERA_UPLOAD_TOKEN;
    if (token && request.headers.get("x-upload-token") !== token) {
      return new Response("unauthorized", { status: 401 });
    }
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    const deviceId = request.headers.get("x-device-id")?.trim().slice(0, 64);
    if (!deviceId) return new Response("x-device-id header required", { status: 400 });
    await ctx.runMutation(internal.health.recordHeartbeat, {
      teddy: who.teddy,
      deviceId: `${deviceId}-cam`,
      source: "camera-trigger",
    });
    const trigger = await ctx.runMutation(internal.signCamera.claimTrigger, { teddy: who.teddy, deviceId });
    if (!trigger) return new Response(null, { status: 204 });
    return new Response(JSON.stringify(trigger), { status: 200, headers: { "Content-Type": "application/json" } });
  }),
});

// On-device sign reader (device/ folder): downloads the signs taught in the app and a
// speech clip per sign. Same token rule as the camera: x-upload-token is required
// only when CAMERA_UPLOAD_TOKEN is set. See convex/deviceBundle.ts.
http.route({
  path: "/api/device-bundle",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const token = process.env.CAMERA_UPLOAD_TOKEN;
    if (token && request.headers.get("x-upload-token") !== token) {
      return new Response("unauthorized", { status: 401 });
    }
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    const bundle = await buildDeviceBundle(ctx, who.teddy);
    return new Response(JSON.stringify(bundle), { status: 200, headers: { "Content-Type": "application/json" } });
  }),
});

http.route({
  path: "/api/camera-snapshot",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const json = (body: unknown, status: number) =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

    const uploadToken = process.env.CAMERA_UPLOAD_TOKEN;
    if (uploadToken && request.headers.get("x-upload-token") !== uploadToken) {
      return json({ success: false, error: "invalid upload token" }, 401);
    }
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    const deviceId = request.headers.get("x-device-id")?.trim().slice(0, 64);
    if (!deviceId) return json({ success: false, error: "missing x-device-id" }, 400);

    const bytes = await request.arrayBuffer();
    const head = new Uint8Array(bytes, 0, Math.min(3, bytes.byteLength));
    if (bytes.byteLength < 100 || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
      return json({ success: false, error: "body is not a JPEG" }, 415);
    }
    if (bytes.byteLength > MAX_JPEG_BYTES) return json({ success: false, error: "image too large" }, 413);

    const storageId = await ctx.storage.store(new Blob([bytes], { type: "image/jpeg" }));
    const result = await ctx.runMutation(internal.signCamera.addFrame, {
      teddy: who.teddy,
      deviceId,
      storageId,
      size: bytes.byteLength,
      sequenceId: request.headers.get("x-sequence-id")?.trim() || undefined,
      index: intHeader(request, "x-frame-index"),
      total: intHeader(request, "x-frame-count"),
    });
    if (!result) {
      await ctx.storage.delete(storageId);
      return json({ success: false, error: "sequence closed, unknown or duplicate frame" }, 409);
    }
    return json({ success: true, ...result }, 200);
  }),
});

http.route({
  path: "/api/hardware-sync",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // The teddy polls this every few seconds. Each poll records a heartbeat and
    // hands out at most one ready command (marked 'sent' in the same transaction).
    // Optional query params: ?device=teddy-esp32&rssi=-60&fw=1.2.0&uptime=<ms>
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    const command = await ctx.runMutation(internal.speaker.claimNext, {
      teddy: who.teddy,
      ...parseDeviceParams(new URL(request.url).searchParams),
    });
    if (command) {
      return new Response(
        JSON.stringify({ hasCommand: true, ...command, payload: command.text }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ hasCommand: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

const CORS_HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
};

function parseDeviceParams(params: URLSearchParams) {
  const rssi = Number(params.get("rssi"));
  const uptimeMs = Number(params.get("uptime"));
  return {
    deviceId: params.get("device") || "teddy-esp32",
    rssi: params.has("rssi") && Number.isFinite(rssi) ? rssi : undefined,
    firmware: params.get("fw") ?? undefined,
    uptimeMs: params.has("uptime") && Number.isFinite(uptimeMs) ? uptimeMs : undefined,
  };
}

// Reachability probe used by the /status dashboard (browser fetch, so CORS is open).
http.route({
  path: "/api/health",
  method: "GET",
  handler: httpAction(async () => {
    return new Response(JSON.stringify({ ok: true, serverTime: Date.now() }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  }),
});

// Explicit heartbeat for devices that don't poll /api/hardware-sync
// (e.g. the fall/cry sensor boards). Same optional query params.
http.route({
  path: "/api/heartbeat",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    await ctx.runMutation(internal.health.recordHeartbeat, {
      teddy: who.teddy,
      source: "heartbeat",
      ...parseDeviceParams(new URL(request.url).searchParams),
    });
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  }),
});

// ESP32 calls this after it finishes playing a command: POST {"id": "<command id>"}
http.route({
  path: "/api/hardware-ack",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const who = await teddyOf(ctx, request);
    if (who instanceof Response) return who;
    let id: unknown;
    try {
      id = ((await request.json()) as { id?: unknown }).id;
    } catch {}
    if (typeof id !== "string") {
      return new Response(JSON.stringify({ success: false, error: "missing id" }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }
    const found = await ctx.runMutation(internal.health.ackCommand, { teddy: who.teddy, id });
    return new Response(JSON.stringify({ success: found }), {
      status: found ? 200 : 404,
      headers: CORS_HEADERS,
    });
  }),
});

export default http;
