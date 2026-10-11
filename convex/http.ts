import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

const STATUS_TEST_PREFIX = "[STATUS TEST]";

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
    const message =
      typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 200) : "Cry detected";
    const confidence =
      typeof body.confidence === "number" && Number.isFinite(body.confidence)
        ? Math.min(1, Math.max(0, body.confidence))
        : undefined;

    const result = await ctx.runMutation(internal.alerts.recordCry, {
      message,
      confidence,
      test: message.startsWith(STATUS_TEST_PREFIX) || undefined,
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
    const message =
      typeof body.message === "string" && body.message.trim()
        ? body.message.trim().slice(0, 200)
        : "Fall detected by hardware!";
    const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

    await ctx.runMutation(internal.alerts.recordAlert, {
      type: "fall_detection",
      message,
      accelDeviation: num(body.accelDeviation),
      gyroMagnitude: num(body.gyroMagnitude),
      freefallDetected: typeof body.freefallDetected === "boolean" ? body.freefallDetected : undefined,
      test: message.startsWith(STATUS_TEST_PREFIX) || undefined,
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

http.route({
  path: "/api/hardware-sync",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // The teddy polls this every few seconds. Each poll records a heartbeat and
    // hands out at most one ready command (marked 'sent' in the same transaction).
    // Optional query params: ?device=teddy-esp32&rssi=-60&fw=1.2.0&uptime=<ms>
    const command = await ctx.runMutation(
      internal.speaker.claimNext,
      parseDeviceParams(new URL(request.url).searchParams),
    );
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
    await ctx.runMutation(internal.health.recordHeartbeat, {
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
    const found = await ctx.runMutation(internal.health.ackCommand, { id });
    return new Response(JSON.stringify({ success: found }), {
      status: found ? 200 : 404,
      headers: CORS_HEADERS,
    });
  }),
});

export default http;
