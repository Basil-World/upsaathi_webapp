"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ConvexProvider, ConvexReactClient, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { getMqttConfig } from "@/utils/mqttService";
import {
  type CheckResult,
  type CheckStatus,
  DEFAULT_EXTERNAL_PROBES,
  checkMqtt,
  checkPermission,
  formatAge,
  getConvexSiteUrl,
  getCustomProbes,
  probeHttp,
  requestPermission,
  withTimeout,
} from "@/utils/healthChecks";
import styles from "./status.module.css";

const AUTO_REFRESH_MS = 20_000;
const DEVICE_FRESH_MS = 25_000; // teddy polls every 10s; allow one missed poll before warning
const DEVICE_STALE_MS = 60_000;
const STUCK_COMMAND_MS = 30_000;
const SPEAKER_TIMEOUT_MS = 15_000; // speech generation
const TEDDY_PICKUP_TIMEOUT_MS = 30_000; // teddy polls every ~10s
const ALERT_TIMEOUT_MS = 10_000;
const WS_CONNECT_TIMEOUT_MS = 8_000;

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
const SITE_URL = getConvexSiteUrl(CONVEX_URL);
const CUSTOM_PROBES = getCustomProbes();
const PERMISSIONS = [
  { key: "microphone", label: "Microphone (cry detection, speech therapy)" },
  { key: "camera", label: "Camera (sign-to-speech)" },
  { key: "geolocation", label: "Location (GPS fencing)" },
] as const;
const MANUAL_CHECKLIST = [
  "Teddy / ESP32 battery charged",
  "Speaker volume turned up",
  "Demo phone and teddy on the same Wi-Fi / hotspot",
  "Tunnels (ngrok / cloudflared) running and URLs match firmware",
  "Do Not Disturb on, screen auto-lock off",
];

type Labeled = CheckResult & { label: string };
type Results = Record<string, Labeled>;
type LogEntry = { time: number; label: string; status: CheckStatus; detail: string };
type AlertKind = "cry" | "fall";
type PipelineTest = { marker: string; started: number; doneLatency?: number; error?: string };

type SystemStatus = FunctionReturnType<typeof api.health.getSystemStatus>;
type TestCommand = FunctionReturnType<typeof api.health.getCommand> | undefined;

interface Hardware {
  status: SystemStatus | undefined;
  speaker: {
    testId: Id<"hardware_commands"> | null;
    command: TestCommand;
    heard: boolean;
    message: string;
    setMessage: (message: string) => void;
    start: () => void;
    markHeard: () => void;
    cancel: () => void;
  };
  pipelines: Record<AlertKind, PipelineTest | null>;
  startPipeline: (kind: AlertKind) => void;
}

const STATUS_TEXT: Record<CheckStatus, string> = {
  ok: "OK",
  warn: "Check",
  fail: "Down",
  pending: "Checking",
  idle: "Not run",
};

function maskUrl(url: string) {
  return url.replace(/\/\/[^@/]+@/, "//***@");
}

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

const noopSubscribe = () => () => {};

export default function StatusPage() {
  // Every check is live and browser-side, so skip SSR to avoid hydration mismatches
  const isClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!isClient) return <div className={styles.page} />;
  return <ClientStatusPage />;
}

function ClientStatusPage() {
  const [client] = useState(() => (CONVEX_URL ? new ConvexReactClient(CONVEX_URL) : null));
  if (!client) return <Dashboard client={null} hw={null} />;
  return (
    <ConvexProvider client={client}>
      <ConvexBackedDashboard client={client} />
    </ConvexProvider>
  );
}

// Owns every Convex hook so <Dashboard> can derive all results during render.
function ConvexBackedDashboard({ client }: { client: ConvexReactClient }) {
  const status = useQuery(api.health.getSystemStatus);
  const sendTestSound = useMutation(api.health.sendTestSound);
  const cancelPendingTests = useMutation(api.health.cancelPendingTestCommands);
  const resolveAlert = useMutation(api.alerts.resolveAlert);

  const [testId, setTestId] = useState<Id<"hardware_commands"> | null>(null);
  const [heard, setHeard] = useState(false);
  const [message, setMessage] = useState("");
  const command = useQuery(api.health.getCommand, testId ? { id: testId } : "skip");

  const [pipelines, setPipelines] = useState<Record<AlertKind, PipelineTest | null>>({ cry: null, fall: null });
  const resolving = useRef(new Set<string>());

  // Once a simulated alert syncs back, resolve it so it doesn't linger in the app
  const latestAlert = status?.latestAlert;
  useEffect(() => {
    if (!latestAlert) return;
    for (const kind of ["cry", "fall"] as const) {
      const test = pipelines[kind];
      if (!test || test.doneLatency !== undefined || latestAlert.message !== test.marker) continue;
      if (resolving.current.has(test.marker)) continue;
      resolving.current.add(test.marker);
      const doneLatency = Date.now() - test.started;
      void resolveAlert({ id: latestAlert._id }).finally(() =>
        setPipelines((p) => (p[kind]?.marker === test.marker ? { ...p, [kind]: { ...test, doneLatency } } : p)),
      );
    }
  }, [latestAlert, pipelines, resolveAlert]);

  const startPipeline = (kind: AlertKind) => {
    const marker = `[STATUS TEST] ${kind} pipeline ${Date.now()}`;
    setPipelines((p) => ({ ...p, [kind]: { marker, started: Date.now() } }));
    // no-cors + text/plain body = no CORS preflight, same request shape the ESP32 sends
    fetch(`${SITE_URL}/api/${kind}-detected`, {
      method: "POST",
      mode: "no-cors",
      body: JSON.stringify({ message: marker }),
    }).catch((e: Error) =>
      setPipelines((p) => (p[kind]?.marker === marker ? { ...p, [kind]: { ...p[kind]!, error: e.message } } : p)),
    );
  };

  const hw: Hardware = {
    status,
    speaker: {
      testId,
      command,
      heard,
      message,
      setMessage,
      start: () => {
        setHeard(false);
        void sendTestSound({ payload: message.trim() || undefined }).then(setTestId);
      },
      markHeard: () => setHeard(true),
      cancel: () => void cancelPendingTests({}).then(() => setTestId(null)),
    },
    pipelines,
    startPipeline,
  };
  return <Dashboard client={client} hw={hw} />;
}

function deriveConfigResults(): Results {
  const mqttUrl = getMqttConfig().url;
  return {
    "convex.config": {
      label: "Deployment URL configured",
      ...(CONVEX_URL
        ? { status: "ok", detail: CONVEX_URL }
        : { status: "fail", detail: "NEXT_PUBLIC_CONVEX_URL is not set — run `npx convex dev` or add it to .env.local / Vercel" }),
    },
    "mqtt.config": {
      label: "Broker URL configured",
      ...(process.env.NEXT_PUBLIC_MQTT_URL
        ? { status: "ok", detail: maskUrl(mqttUrl) }
        : { status: "warn", detail: `NEXT_PUBLIC_MQTT_URL not set — using hard-coded fallback ${mqttUrl}` }),
    },
  };
}

function deriveHardwareResults(hw: Hardware, now: number): Results {
  const out: Results = {};
  const { status, speaker } = hw;

  // Device heartbeats
  if (status === undefined) {
    out["hw.devices"] = { label: "ESP32 heartbeat", status: "pending", detail: "Loading…" };
  } else if (status.devices.length === 0) {
    out["hw.devices"] = {
      label: "ESP32 heartbeat",
      status: "fail",
      detail: "No device has ever called Convex. Check ESP32 power, Wi-Fi and the Convex site URL in firmware.",
    };
  } else {
    out["hw.devices"] = { label: "ESP32 heartbeat", status: "ok", detail: `${status.devices.length} device(s) known` };
    for (const d of status.devices) {
      const age = now - d.lastSeen;
      const weak = d.rssi !== undefined && d.rssi < -80;
      const extras = [
        d.rssi !== undefined ? `Wi-Fi ${d.rssi} dBm${weak ? " (weak)" : ""}` : null,
        d.firmware ? `fw ${d.firmware}` : null,
        `via ${d.source}`,
      ]
        .filter(Boolean)
        .join(" · ");
      out[`hw.device.${d.deviceId}`] = {
        label: d.deviceId,
        status: age < DEVICE_FRESH_MS && !weak ? "ok" : age < DEVICE_STALE_MS ? "warn" : "fail",
        detail: `Last seen ${formatAge(age)} · ${extras}`,
      };
    }
  }

  // Command queue + leftover alerts
  if (status) {
    const oldestAge = status.oldestPendingTimestamp ? now - status.oldestPendingTimestamp : 0;
    out["hw.queue"] = {
      label: "Speaker command queue",
      ...(status.pendingCommandCount === 0
        ? { status: "ok", detail: "Empty — ESP32 is keeping up" }
        : oldestAge > STUCK_COMMAND_MS
          ? {
              status: "warn",
              detail: `${status.pendingCommandCount} command(s) stuck for ${formatAge(oldestAge).replace(" ago", "")} — the teddy isn't checking in, or speech generation is failing (Convex logs: speaker:deliver).`,
            }
          : { status: "ok", detail: `${status.pendingCommandCount} command(s) in flight` }),
    };
    out["hw.alerts"] = {
      label: "Unresolved alerts",
      ...(status.unresolvedAlertCount === 0
        ? { status: "ok", detail: "None — app starts clean" }
        : { status: "warn", detail: `${status.unresolvedAlertCount} unresolved alert(s) will show in the app's alert island` }),
    };
  }

  // Speaker end-to-end
  const speakerLabel = "Speaker end-to-end test";
  const cmd = speaker.command;
  if (!speaker.testId) {
    out["hw.speaker"] = { label: speakerLabel, status: "idle", detail: "Generates speech in Convex (Google TTS); the teddy fetches it on its next check-in" };
  } else if (cmd === undefined) {
    out["hw.speaker"] = { label: speakerLabel, status: "pending", detail: "Queuing…" };
  } else if (cmd === null) {
    out["hw.speaker"] = { label: speakerLabel, status: "idle", detail: "Test command was cancelled" };
  } else if (cmd.status === "failed") {
    out["hw.speaker"] = { label: speakerLabel, status: "fail", detail: cmd.error ?? "Delivery failed" };
  } else if (cmd.status === "expired") {
    out["hw.speaker"] = { label: speakerLabel, status: "fail", detail: cmd.error ?? "Teddy never fetched it" };
  } else if (cmd.status === "generating") {
    const age = now - cmd.timestamp;
    out["hw.speaker"] = {
      label: speakerLabel,
      ...(age < SPEAKER_TIMEOUT_MS
        ? { status: "pending", detail: `${Math.round(age / 1000)}s — generating speech…` }
        : { status: "fail", detail: `Speech generation stuck for ${SPEAKER_TIMEOUT_MS / 1000}s — check Convex logs` }),
    };
  } else if (cmd.status === "pending") {
    const age = now - cmd.timestamp;
    out["hw.speaker"] = {
      label: speakerLabel,
      ...(age < TEDDY_PICKUP_TIMEOUT_MS
        ? { status: "pending", detail: `${Math.round(age / 1000)}s — audio ready, waiting for the teddy to check in…` }
        : { status: "fail", detail: `Teddy hasn't fetched it in ${TEDDY_PICKUP_TIMEOUT_MS / 1000}s — is it online? (see heartbeat above)` }),
    };
  } else {
    const deliveredMs = cmd.sentAt ? cmd.sentAt - cmd.timestamp : undefined;
    out["hw.speaker"] = cmd.ackedAt
      ? { label: speakerLabel, status: "ok", detail: "ESP32 confirmed playback", latencyMs: cmd.ackedAt - cmd.timestamp }
      : speaker.heard
        ? { label: speakerLabel, status: "ok", detail: "Delivered and confirmed audible", latencyMs: deliveredMs }
        : {
            label: speakerLabel,
            status: "warn",
            detail: "Teddy fetched it — did you hear it? (firmware POSTs /api/hardware-ack to confirm automatically)",
            latencyMs: deliveredMs,
          };
  }

  // Sensor -> alert pipelines
  for (const kind of ["cry", "fall"] as const) {
    const label = `${kind === "cry" ? "Cry" : "Fall"} detection endpoint`;
    const test = hw.pipelines[kind];
    const key = `hw.pipeline.${kind}`;
    if (!test) {
      out[key] = { label, status: "idle", detail: `Simulates the ESP32 POST to /api/${kind}-detected` };
    } else if (test.error) {
      out[key] = { label, status: "fail", detail: `POST failed: ${test.error}` };
    } else if (test.doneLatency !== undefined) {
      out[key] = { label, status: "ok", detail: "Alert stored and synced back (auto-resolved)", latencyMs: test.doneLatency };
    } else if (status?.latestAlert?.message === test.marker) {
      out[key] = { label, status: "pending", detail: "Alert arrived, resolving…" };
    } else if (now - test.started > ALERT_TIMEOUT_MS) {
      out[key] = { label, status: "fail", detail: `No alert arrived within ${ALERT_TIMEOUT_MS / 1000}s — is convex/http.ts deployed?` };
    } else {
      out[key] = { label, status: "pending", detail: "Posted, waiting for alert to sync…" };
    }
  }
  return out;
}

function Dashboard({ client, hw }: { client: ConvexReactClient | null; hw: Hardware | null }) {
  const now = useNow(1000);
  const [asyncResults, setAsyncResults] = useState<Results>({});
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<number | null>(null);

  const report = useCallback((key: string, label: string, result: CheckResult) => {
    setAsyncResults((r) => ({ ...r, [key]: { ...result, label } }));
  }, []);

  const runActiveChecks = useCallback(async () => {
    setRunning(true);
    const tasks: Promise<void>[] = [];
    const run = (key: string, label: string, check: () => Promise<CheckResult>) => {
      report(key, label, { status: "pending", detail: "Checking…" });
      tasks.push(
        check()
          .catch((e: Error) => ({ status: "fail" as const, detail: e.message }))
          .then((result) => report(key, label, result)),
      );
    };

    if (client) {
      run("convex.query", "Query round-trip", async () => {
        const started = performance.now();
        await withTimeout(client.query(api.health.ping, {}), 8000, "Convex query");
        const latencyMs = Math.round(performance.now() - started);
        return { status: latencyMs > 1500 ? "warn" : "ok", detail: "Functions deployed and answering", latencyMs };
      });
    }
    if (SITE_URL) {
      run("convex.http", "HTTP actions (what the ESP32 calls)", async () => {
        const started = performance.now();
        const res = await withTimeout(fetch(`${SITE_URL}/api/health`, { cache: "no-store" }), 8000, "HTTP health");
        const latencyMs = Math.round(performance.now() - started);
        if (res.status === 404) {
          return { status: "fail", detail: `${SITE_URL}/api/health → 404. Deploy latest convex/http.ts (npx convex dev / deploy)` };
        }
        if (!res.ok) return { status: "fail", detail: `${SITE_URL}/api/health → HTTP ${res.status}` };
        return { status: "ok", detail: SITE_URL, latencyMs };
      });
    }
    run("mqtt.broker", "Broker connect + echo", () => checkMqtt());
    for (const probe of CUSTOM_PROBES) {
      run(`net.custom.${probe.url}`, probe.name, () => probeHttp(probe.url));
    }
    for (const probe of DEFAULT_EXTERNAL_PROBES) {
      run(`net.ext.${probe.url}`, probe.name, () => probeHttp(probe.url));
    }
    for (const p of PERMISSIONS) {
      run(`device.perm.${p.key}`, p.label, () => checkPermission(p.key));
    }
    report("device.online", "Internet connection", navigator.onLine
      ? { status: "ok", detail: "Browser reports online" }
      : { status: "fail", detail: "Browser reports offline" });
    report("device.secure", "Secure context (HTTPS)", window.isSecureContext
      ? { status: "ok", detail: window.location.origin }
      : { status: "fail", detail: "Mic, camera and location are blocked on plain HTTP — open via HTTPS or localhost" });

    await Promise.all(tasks);
    setLastRun(Date.now());
    setRunning(false);
  }, [client, report]);

  // Live websocket state
  useEffect(() => {
    if (!client) return;
    const started = Date.now();
    const update = () => {
      const s = client.connectionState();
      const label = "Realtime WebSocket";
      if (s.isWebSocketConnected) {
        report("convex.ws", label, {
          status: s.connectionRetries > 0 ? "warn" : "ok",
          detail: s.connectionRetries > 0 ? `Connected after ${s.connectionRetries} retries` : "Connected",
        });
      } else if (s.hasEverConnected) {
        report("convex.ws", label, { status: "fail", detail: "Disconnected — reconnecting…" });
      } else if (Date.now() - started > WS_CONNECT_TIMEOUT_MS) {
        report("convex.ws", label, { status: "fail", detail: `Can't open WebSocket to ${CONVEX_URL} (${s.connectionRetries} retries)` });
      } else {
        report("convex.ws", label, { status: "pending", detail: "Connecting…" });
      }
    };
    const unsubscribe = client.subscribeToConnectionState(update);
    // Never-connected clients don't emit changes, so also poll
    const timer = setInterval(update, 1000);
    return () => {
      unsubscribe();
      clearInterval(timer);
    };
  }, [client, report]);

  useEffect(() => {
    const first = setTimeout(() => void runActiveChecks(), 0);
    const timer = autoRefresh ? setInterval(() => void runActiveChecks(), AUTO_REFRESH_MS) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [autoRefresh, runActiveChecks]);

  const results: Results = {
    ...deriveConfigResults(),
    ...asyncResults,
    ...(hw ? deriveHardwareResults(hw, now) : {}),
  };
  if (results["hw.devices"]?.status === "pending" && results["convex.ws"]?.status === "fail") {
    results["hw.devices"] = { label: "ESP32 heartbeat", status: "fail", detail: "Unknown — can't read heartbeats while Convex is unreachable" };
  }

  // Event log: record settled status changes (adjust-state-during-render pattern)
  const settled: Record<string, CheckStatus> = {};
  for (const [key, r] of Object.entries(results)) {
    if (r.status !== "pending") settled[key] = r.status;
  }
  const [prevSettled, setPrevSettled] = useState<Record<string, CheckStatus>>({});
  const [log, setLog] = useState<LogEntry[]>([]);
  const changed = Object.keys(settled).filter((key) => prevSettled[key] !== settled[key]);
  if (changed.length > 0) {
    setPrevSettled({ ...prevSettled, ...settled });
    const entries = changed.map((key) => ({ time: now, label: results[key].label, status: settled[key], detail: results[key].detail }));
    setLog([...entries, ...log].slice(0, 60));
  }

  const all = Object.values(results);
  const fails = all.filter((r) => r.status === "fail");
  const warns = all.filter((r) => r.status === "warn");
  const pendingCount = all.filter((r) => r.status === "pending").length;
  const overall: CheckStatus = fails.length ? "fail" : warns.length ? "warn" : pendingCount ? "pending" : "ok";
  const headline = {
    fail: `Not ready — ${fails.length} problem${fails.length === 1 ? "" : "s"}`,
    warn: `Ready with ${warns.length} warning${warns.length === 1 ? "" : "s"}`,
    pending: "Running checks…",
    ok: "All systems go",
    idle: "",
  }[overall];

  const row = (key: string, action?: ReactNode) => <Row key={key} result={results[key]} action={action} />;
  const speakerStatus = results["hw.speaker"]?.status;

  return (
    <div className={styles.page}>
      <header className={`${styles.banner} ${styles[overall]}`}>
        <div>
          <p className={styles.eyebrow}>Upsaathi pre-demo check</p>
          <h1 className={styles.headline}>{headline}</h1>
          <p className={styles.sub}>
            {lastRun ? `Last full run ${new Date(lastRun).toLocaleTimeString()}` : "Starting…"}
            {autoRefresh ? ` · auto-refresh every ${AUTO_REFRESH_MS / 1000}s` : ""}
          </p>
        </div>
        <div className={styles.bannerActions}>
          <label className={styles.toggle}>
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
            Auto-refresh
          </label>
          <button className={styles.primary} onClick={() => void runActiveChecks()} disabled={running}>
            {running ? "Checking…" : "Run all checks"}
          </button>
          <a className={styles.secondary} href="/" target="_blank" rel="noreferrer">
            Open app ↗
          </a>
        </div>
      </header>

      {fails.length > 0 && (
        <section className={styles.problems}>
          <h2>Fix before the demo</h2>
          <ul>
            {fails.map((f) => (
              <li key={f.label}>
                <strong>{f.label}:</strong> {f.detail}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className={styles.grid}>
        <Section title="Convex backend" hint="Database, realtime sync and the HTTP endpoints hardware posts to">
          {row("convex.config")}
          {client && row("convex.ws")}
          {client && row("convex.query")}
          {SITE_URL && row("convex.http")}
        </Section>

        {hw ? (
          <>
            <Section title="Teddy hardware" hint="Convex makes a WAV with Google TTS; the teddy polls /api/hardware-sync and acks playback">
              {row("hw.devices")}
              {hw.status?.devices.map((d) => row(`hw.device.${d.deviceId}`))}
              {row("hw.queue")}
              {row(
                "hw.speaker",
                <>
                  {speakerStatus === "warn" && hw.speaker.command?.status === "sent" && (
                    <button className={styles.small} onClick={hw.speaker.markHeard}>I heard it</button>
                  )}
                  {speakerStatus === "fail" && (
                    <button className={styles.small} onClick={hw.speaker.cancel}>Cancel queued tests</button>
                  )}
                  <form
                    className={styles.speakForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      hw.speaker.start();
                    }}
                  >
                    <input
                      className={styles.speakInput}
                      value={hw.speaker.message}
                      onChange={(e) => hw.speaker.setMessage(e.target.value)}
                      placeholder="Speak a message…"
                      aria-label="Message for the teddy to speak"
                      maxLength={500}
                    />
                    <button className={styles.small} type="submit" disabled={speakerStatus === "pending"}>
                      {hw.speaker.message.trim() ? "Speak" : hw.speaker.testId ? "Test again" : "Play test sound"}
                    </button>
                  </form>
                </>,
              )}
            </Section>
            <Section title="Sensor → alert pipeline" hint="Simulates the ESP32 POST and waits for the alert to sync back">
              {(["cry", "fall"] as const).map((kind) =>
                row(
                  `hw.pipeline.${kind}`,
                  <button
                    className={styles.small}
                    onClick={() => hw.startPipeline(kind)}
                    disabled={results[`hw.pipeline.${kind}`]?.status === "pending"}
                  >
                    Simulate
                  </button>,
                ),
              )}
              {row("hw.alerts")}
            </Section>
          </>
        ) : (
          <Section title="Teddy hardware" hint="Needs Convex — set NEXT_PUBLIC_CONVEX_URL first">
            <p className={styles.empty}>Hardware checks run through Convex and are unavailable until it is configured.</p>
          </Section>
        )}

        <Section title="MQTT broker (optional)" hint="Not used by reminders yet — the teddy polls Convex directly">
          {row("mqtt.config")}
          {row("mqtt.broker")}
        </Section>

        <Section title="Tunnels & external services" hint="Set NEXT_PUBLIC_HEALTH_PROBES to add your tunnel URLs">
          {CUSTOM_PROBES.length === 0 && (
            <p className={styles.empty}>
              No tunnels configured. Add e.g.{" "}
              <code>{`NEXT_PUBLIC_HEALTH_PROBES='[{"name":"ngrok","url":"https://…"}]'`}</code>
            </p>
          )}
          {CUSTOM_PROBES.map((p) => row(`net.custom.${p.url}`))}
          {DEFAULT_EXTERNAL_PROBES.map((p) => row(`net.ext.${p.url}`))}
        </Section>

        <Section title="This demo device" hint="Run this page on the phone/laptop you will demo from">
          {row("device.online")}
          {row("device.secure")}
          {PERMISSIONS.map((p) =>
            row(
              `device.perm.${p.key}`,
              results[`device.perm.${p.key}`]?.status === "warn" ? (
                <button
                  className={styles.small}
                  onClick={() =>
                    requestPermission(p.key)
                      .catch(() => undefined)
                      .then(() => checkPermission(p.key))
                      .then((r) => report(`device.perm.${p.key}`, p.label, r))
                  }
                >
                  Grant
                </button>
              ) : undefined,
            ),
          )}
        </Section>

        <Checklist />
      </div>

      <section className={styles.card}>
        <h2 className={styles.sectionTitle}>Event log</h2>
        {log.length === 0 ? (
          <p className={styles.empty}>Status changes will appear here.</p>
        ) : (
          <ul className={styles.log}>
            {log.map((entry, i) => (
              <li key={`${entry.time}-${i}`}>
                <span className={`${styles.dot} ${styles[entry.status]}`} />
                <time>{new Date(entry.time).toLocaleTimeString()}</time>
                <strong>{entry.label}</strong>
                <span className={styles.muted}>{entry.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {SITE_URL && (
        <section className={styles.card}>
          <h2 className={styles.sectionTitle}>Endpoints for ESP32 firmware</h2>
          <ul className={styles.endpoints}>
            <li><code>GET {SITE_URL}/api/hardware-sync?device=teddy-esp32&amp;rssi=&lt;dBm&gt;&amp;fw=&lt;version&gt;</code> every ~10s; returns <code>{`{"hasCommand","id","text","audio_url"}`}</code> (also counts as heartbeat)</li>
            <li><code>POST {SITE_URL}/api/hardware-ack</code> body <code>{`{"id":"<command id>"}`}</code> after audio finishes</li>
            <li><code>POST {SITE_URL}/api/cry-detected</code> · <code>POST {SITE_URL}/api/fall-detected</code></li>
          </ul>
        </section>
      )}
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className={styles.card}>
      <h2 className={styles.sectionTitle}>{title}</h2>
      <p className={styles.hint}>{hint}</p>
      <div className={styles.rows}>{children}</div>
    </section>
  );
}

function Row({ result, action }: { result?: Labeled; action?: ReactNode }) {
  if (!result) return null;
  return (
    <div className={styles.row}>
      <span className={`${styles.dot} ${styles[result.status]}`} aria-hidden />
      <div className={styles.rowBody}>
        <div className={styles.rowHead}>
          <span className={styles.rowLabel}>{result.label}</span>
          <span className={`${styles.pill} ${styles[result.status]}`}>{STATUS_TEXT[result.status]}</span>
          {result.latencyMs !== undefined && <span className={styles.latency}>{result.latencyMs} ms</span>}
        </div>
        <p className={styles.detail}>{result.detail}</p>
      </div>
      {action && <div className={styles.rowAction}>{action}</div>}
    </div>
  );
}

function Checklist() {
  const storageKey = "upsaathi_status_checklist";
  const [checked, setChecked] = useState<boolean[]>(() => MANUAL_CHECKLIST.map(() => false));
  useEffect(() => {
    const load = setTimeout(() => {
      try {
        const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "null");
        if (Array.isArray(saved)) setChecked(MANUAL_CHECKLIST.map((_, i) => saved[i] === true));
      } catch {}
    }, 0);
    return () => clearTimeout(load);
  }, []);
  const toggle = (i: number) => {
    const next = checked.map((c, j) => (j === i ? !c : c));
    setChecked(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {}
  };
  return (
    <section className={styles.card}>
      <h2 className={styles.sectionTitle}>Manual checklist</h2>
      <p className={styles.hint}>Things software can&apos;t see</p>
      <ul className={styles.checklist}>
        {MANUAL_CHECKLIST.map((item, i) => (
          <li key={item}>
            <label>
              <input type="checkbox" checked={checked[i]} onChange={() => toggle(i)} />
              <span>{item}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
