import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api, internal } from "./_generated/api";

const http = httpRouter();

http.route({
  path: "/api/cry-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    // Log the raw incoming request so we can see if it reached Convex
    const rawBody = await request.clone().text();
    console.log("🔥 INCOMING HARDWARE REQUEST 🔥:", rawBody);
    
    let message = "Cry detected via Edge Impulse!";
    try {
      const body = await request.json();
      if (body.message) {
        message = body.message;
      }
    } catch (e) {
      // Ignored if they don't send valid JSON
    }

    await ctx.runMutation(api.alerts.addAlert, {
      type: "cry_detection",
      message: message,
    });

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }),
});

http.route({
  path: "/api/fall-detected",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.clone().text();
    console.log("💥 INCOMING FALL DETECTION REQUEST 💥:", rawBody);
    
    let payload: any = {
      type: "fall_detection",
      message: "Fall detected by hardware!",
    };
    try {
      const body = await request.json();
      if (body.message) {
        payload.message = body.message;
      }
      if (typeof body.accelDeviation === "number") payload.accelDeviation = body.accelDeviation;
      if (typeof body.gyroMagnitude === "number") payload.gyroMagnitude = body.gyroMagnitude;
      if (typeof body.freefallDetected === "boolean") payload.freefallDetected = body.freefallDetected;
    } catch (e) {}

    await ctx.runMutation(api.alerts.addAlert, payload);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }),
});

http.route({
  path: "/api/hardware-sync",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    // Every poll doubles as a heartbeat for the status dashboard.
    // Optional query params: ?device=teddy-esp32&rssi=-60&fw=1.2.0
    await ctx.runMutation(internal.health.recordHeartbeat, {
      source: "hardware-sync",
      ...parseDeviceParams(new URL(request.url).searchParams),
    });

    // Get pending commands
    const pendingCommands = await ctx.runQuery(api.hardware.getPendingCommands, {});
    
    if (pendingCommands.length > 0) {
      const command = pendingCommands[0];
      
      // Mark as sent
      await ctx.runMutation(api.hardware.markCommandSent, { id: command._id });
      
      return new Response(JSON.stringify({ 
        hasCommand: true, 
        action: command.action,
        payload: command.payload,
        audio_url: command.audio_url,
        id: command._id,
      }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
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
