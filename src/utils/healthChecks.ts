// Probes used by the /status pre-demo dashboard. Everything here runs in the
// browser on purpose: the demo phone/laptop is on the same network as the
// teddy, so this sees exactly what the app will see during the demo.
import mqtt from "mqtt";
import { getMqttConfig } from "./mqttService";

export type CheckStatus = "ok" | "warn" | "fail" | "pending" | "idle";

export interface CheckResult {
  status: CheckStatus;
  detail: string;
  latencyMs?: number;
}

export interface HttpProbe {
  name: string;
  url: string;
}

export const DEFAULT_EXTERNAL_PROBES: HttpProbe[] = [
  {
    name: "MediaPipe CDN (sign-to-speech)",
    url: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm/vision_wasm_internal.js",
  },
  {
    name: "Hand landmark model",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  },
  { name: "OpenStreetMap tiles (GPS map)", url: "https://a.tile.openstreetmap.org/0/0/0.png" },
];

// Extra endpoints (tunnels, ESP32 local web server, ...) from
// NEXT_PUBLIC_HEALTH_PROBES='[{"name":"ngrok tunnel","url":"https://x.ngrok.app"}]'
export function getCustomProbes(): HttpProbe[] {
  const raw = process.env.NEXT_PUBLIC_HEALTH_PROBES;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is HttpProbe => typeof p?.name === "string" && typeof p?.url === "string",
    );
  } catch {
    return [];
  }
}

export function getConvexSiteUrl(cloudUrl: string | undefined): string | undefined {
  if (process.env.NEXT_PUBLIC_CONVEX_SITE_URL) return process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  if (!cloudUrl) return undefined;
  // Local backend serves HTTP actions on the next port (3210 -> 3211)
  const local = cloudUrl.match(/^(https?:\/\/[^/]+):(\d+)$/);
  if (local) return `${local[1]}:${Number(local[2]) + 1}`;
  return cloudUrl.replace(/\.convex\.cloud\/?$/, ".convex.site");
}

export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function mixedContentProblem(url: string): string | null {
  if (typeof window === "undefined" || window.location.protocol !== "https:") return null;
  if (url.startsWith("http://") || url.startsWith("ws://")) {
    return `Page is HTTPS but ${url} is not — the browser will block it (mixed content). Use wss:// / https:// (e.g. through a tunnel).`;
  }
  return null;
}

// Reachability only: no-cors gives an opaque response, but it resolves only if
// DNS, TLS and the server all answered.
export async function probeHttp(url: string, timeoutMs = 6000): Promise<CheckResult> {
  const mixed = mixedContentProblem(url);
  if (mixed) return { status: "fail", detail: mixed };
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, { mode: "no-cors", cache: "no-store", signal: controller.signal });
    const latencyMs = Math.round(performance.now() - started);
    return {
      status: latencyMs > 2000 ? "warn" : "ok",
      detail: latencyMs > 2000 ? "Reachable but slow" : "Reachable",
      latencyMs,
    };
  } catch (e) {
    return {
      status: "fail",
      detail: controller.signal.aborted ? `No response within ${timeoutMs / 1000}s` : `Unreachable (${(e as Error).message})`,
    };
  } finally {
    clearTimeout(timer);
  }
}

// Connects to the same broker the reminder flow uses, then publishes to a
// private topic and waits for the broker to echo it back.
export function checkMqtt(timeoutMs = 7000): Promise<CheckResult> {
  const { url, username, password } = getMqttConfig();
  const mixed = mixedContentProblem(url);
  if (mixed) return Promise.resolve({ status: "fail", detail: mixed });

  return new Promise((resolve) => {
    const clientId = `status_dash_${Math.random().toString(16).slice(3)}`;
    const topic = `upsaathi/health/${clientId}`;
    const started = performance.now();
    let settled = false;
    const client = mqtt.connect(url, {
      clientId,
      protocolVersion: 5,
      connectTimeout: timeoutMs,
      reconnectPeriod: 0,
      ...(username && password ? { username, password } : {}),
    });

    const finish = (result: CheckResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      client.end(true);
      resolve(result);
    };
    const timer = setTimeout(
      () => finish({ status: "fail", detail: `No broker response from ${url} within ${timeoutMs / 1000}s` }),
      timeoutMs,
    );

    client.on("connect", () => {
      const connectedMs = Math.round(performance.now() - started);
      client.subscribe(topic, { qos: 1 }, (err) => {
        if (err) return finish({ status: "warn", detail: `Connected in ${connectedMs}ms but subscribe failed: ${err.message}` });
        client.publish(topic, String(Date.now()), { qos: 1 });
      });
    });
    client.on("message", (t) => {
      if (t !== topic) return;
      const latencyMs = Math.round(performance.now() - started);
      finish({ status: "ok", detail: `Connected + publish/echo OK (${url})`, latencyMs });
    });
    client.on("error", (err) => finish({ status: "fail", detail: `${url}: ${err.message}` }));
  });
}

export async function checkPermission(name: "microphone" | "camera" | "geolocation"): Promise<CheckResult> {
  if (!navigator.permissions?.query) return { status: "warn", detail: "Permissions API unavailable — test the feature manually" };
  try {
    const state = await navigator.permissions.query({ name: name as PermissionName });
    if (state.state === "granted") return { status: "ok", detail: "Granted" };
    if (state.state === "denied") return { status: "fail", detail: "Denied — re-enable in browser site settings" };
    return { status: "warn", detail: "Not granted yet — grant now so no prompt pops up mid-demo" };
  } catch {
    return { status: "warn", detail: "Browser can't report this permission — test the feature manually" };
  }
}

export async function requestPermission(name: "microphone" | "camera" | "geolocation"): Promise<void> {
  if (name === "geolocation") {
    await new Promise<void>((resolve) =>
      navigator.geolocation.getCurrentPosition(() => resolve(), () => resolve(), { timeout: 10000 }),
    );
    return;
  }
  const stream = await navigator.mediaDevices.getUserMedia(name === "microphone" ? { audio: true } : { video: true });
  stream.getTracks().forEach((track) => track.stop());
}

export function formatAge(ms: number): string {
  if (ms < 1000) return "just now";
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}
