"use client";

import React, { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { Activity, AlertTriangle, Camera, Cloud, Hand, Phone, Radio, Volume2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { formatAgo, formatWhen, useNow } from "@/utils/alertDisplay";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { saveEmergencyContact } from "@/utils/emergencyContact";
import { PageHeader, Screen, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";

// A device counts as online if it checked in this recently (speaker polls every ~10 s,
// camera every ~1 s).
const ONLINE_MS = 30_000;
const SITE_URL =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? process.env.NEXT_PUBLIC_CONVEX_URL?.replace(".convex.cloud", ".convex.site");
const TEST_PREFIX = "[STATUS TEST]"; // the backend hides alerts starting with this from the app

type State = "ok" | "warn" | "fail" | "idle";
const STATE_STYLE: Record<State, { dot: string; label: string; bg: string; fg: string }> = {
  ok: { dot: colors.success, label: "Working", bg: colors.successSoft, fg: colors.success },
  warn: { dot: colors.warning, label: "Check", bg: colors.warningSoft, fg: "#B45309" },
  fail: { dot: colors.danger, label: "Not working", bg: colors.dangerSoft, fg: colors.danger },
  idle: { dot: "#94A3B8", label: "Not set up", bg: "#F1F5F9", fg: colors.muted },
};

function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.match(/Uncaught Error: (.*?)(?:\n|\s+at |$)/)?.[1] ?? msg;
}

function DeviceCard(props: {
  icon: React.ReactNode;
  title: string;
  what: string;
  state: State;
  detail: string;
  children?: React.ReactNode;
}) {
  const st = STATE_STYLE[props.state];
  return (
    <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
        <div style={{ width: "42px", height: "42px", borderRadius: "12px", backgroundColor: colors.primarySoft, color: colors.primary, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          {props.icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
            <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{props.title}</div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700, padding: "3px 10px", borderRadius: "999px", backgroundColor: st.bg, color: st.fg, whiteSpace: "nowrap" }}>
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: st.dot }} />
              {st.label}
            </span>
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{props.what}</div>
          <div style={{ fontSize: "0.85rem", color: "var(--text-main)", marginTop: "4px", overflowWrap: "anywhere" }}>{props.detail}</div>
        </div>
      </div>
      {props.children}
    </div>
  );
}

function TestResult({ text, ok }: { text: string | null; ok?: boolean }) {
  if (!text) return null;
  return (
    <div style={{ fontSize: "0.85rem", padding: "8px 12px", borderRadius: "12px", backgroundColor: ok === undefined ? "#F1F5F9" : ok ? colors.successSoft : colors.dangerSoft, color: ok === undefined ? "var(--text-main)" : ok ? colors.success : colors.danger }}>
      {text}
    </div>
  );
}

export default function DevicesPage() {
  const now = useNow(2_000);
  const system = useQuery(api.health.getSystemStatus);
  const pipeline = useQuery(api.signCamera.pipelineStatus);
  const captures = useQuery(api.signCamera.recentCaptures);
  const cryHistory = useQuery(api.alerts.getCryHistory);
  const fallHistory = useQuery(api.alerts.getFallHistory);

  const sendTestSound = useMutation(api.health.sendTestSound);
  const requestCapture = useMutation(api.signCamera.requestCapture);
  const checkSignService = useAction(api.signCamera.checkSignService);

  // ── speaker test
  const [speech, setSpeech] = useState("Hello! This is the Upsaathi teddy speaker test.");
  const [speakerCmd, setSpeakerCmd] = useState<Id<"hardware_commands"> | null>(null);
  const [speakerError, setSpeakerError] = useState<string | null>(null);
  const command = useQuery(api.health.getCommand, speakerCmd ? { id: speakerCmd } : "skip");

  // ── camera test
  const [cameraTestId, setCameraTestId] = useState<Id<"sign_captures"> | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const cameraTest = cameraTestId ? captures?.find((c) => c._id === cameraTestId) : undefined;

  // ── sensor endpoint + sign service tests
  const [sensorResult, setSensorResult] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [serviceResult, setServiceResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const devices = system?.devices ?? [];
  const speaker = devices
    .filter((d) => d.source !== "camera-trigger" && !d.deviceId.endsWith("-cam"))
    .sort((a, b) => b.lastSeen - a.lastSeen)[0];
  const camera = devices.filter((d) => d.source === "camera-trigger").sort((a, b) => b.lastSeen - a.lastSeen)[0];
  const online = (d?: { lastSeen: number }) => d !== undefined && now - d.lastSeen < ONLINE_MS;

  const speakerState: State = !speaker ? "idle" : online(speaker) ? "ok" : "fail";
  const cameraState: State = !camera ? "idle" : online(camera) ? "ok" : "fail";

  const runSpeakerTest = async () => {
    setSpeakerError(null);
    try {
      setSpeakerCmd(await sendTestSound({ payload: speech.trim() || undefined }));
    } catch (e) {
      setSpeakerError(errorText(e));
    }
  };

  const speakerProgress = (() => {
    if (!speakerCmd) return null;
    if (!command) return { text: "Sending…" };
    if (command.status === "failed") return { text: `Speech could not be made: ${command.error}`, ok: false };
    if (command.ackedAt) return { text: "✓ The teddy played it. Did you hear it?", ok: true };
    if (command.sentAt) return { text: "✓ The teddy downloaded it and is playing it now", ok: true };
    if (command.status === "pending") return { text: "Speech ready. Waiting for the teddy to fetch it (up to 10 s)…" };
    return { text: "Making the speech…" };
  })();

  const runCameraTest = async () => {
    setCameraError(null);
    try {
      setCameraTestId(await requestCapture({ frames: 3 }));
    } catch (e) {
      setCameraError(errorText(e));
    }
  };

  const cameraProgress = (() => {
    if (!cameraTest) return null;
    const n = cameraTest.frames.length;
    if (cameraTest.status === "triggering") return { text: "Waiting for the camera to pick up the request…" };
    if (cameraTest.status === "waiting_photos" || cameraTest.status === "collecting")
      return { text: `Camera is taking photos… ${n}/${cameraTest.requestedFrames} received` };
    if (n > 0) return { text: `✓ The camera sent ${n} photo${n === 1 ? "" : "s"}`, ok: true };
    return { text: cameraTest.error ?? "No photos arrived", ok: false };
  })();

  const runSensorTest = async (kind: "cry" | "fall") => {
    setBusy(kind);
    const started = performance.now();
    try {
      if (!SITE_URL) throw new Error("App is missing NEXT_PUBLIC_CONVEX_URL");
      const res = await fetch(`${SITE_URL}/api/${kind}-detected`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: `${TEST_PREFIX} Devices page ${kind} test`, confidence: 0.99 }),
      });
      const ms = Math.round(performance.now() - started);
      setSensorResult((r) => ({
        ...r,
        [kind]: res.ok
          ? { ok: true, text: `✓ The ${kind} alert endpoint accepted a test alert (${ms} ms). It's hidden from the app.` }
          : { ok: false, text: `Endpoint answered HTTP ${res.status}` },
      }));
    } catch (e) {
      setSensorResult((r) => ({ ...r, [kind]: { ok: false, text: `Could not reach the endpoint: ${errorText(e)}` } }));
    } finally {
      setBusy(null);
    }
  };

  const runServiceTest = async () => {
    setBusy("service");
    try {
      const r = await checkSignService({});
      setServiceResult({ ok: r.ok, text: r.detail });
    } catch (e) {
      setServiceResult({ ok: false, text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  const lastSeenText = (d?: { lastSeen: number; rssi?: number; firmware?: string }) =>
    d
      ? [
          `Last seen ${formatAgo(d.lastSeen, now)}`,
          d.rssi !== undefined ? `Wi-Fi ${d.rssi} dBm` : null,
          d.firmware ? `firmware ${d.firmware}` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : "Never connected. Check power, Wi-Fi and the Convex URL in its firmware.";

  const last = pipeline?.lastRequest;
  const mqttState: State = !last ? "idle" : last.mqttError ? (last.pickedUpAt ? "warn" : "fail") : "ok";
  const mqttDetail = !last
    ? "No camera request yet."
    : last.pickedUpAt
      ? `Last request reached the camera over HTTPS (${formatWhen(last.createdAt, now)})${last.mqttError ? "; the MQTT copy failed, which is fine" : ""}`
      : last.mqttPublishedAt
        ? `Last request was published over MQTT (${formatWhen(last.createdAt, now)})`
        : last.mqttError
          ? `MQTT publish failed: ${last.mqttError}`
          : `Last request ${formatWhen(last.createdAt, now)}: ${last.status}`;

  const problems = [speakerState, cameraState].filter((s) => s === "fail").length + (pipeline && !pipeline.signServiceConfigured ? 1 : 0);
  const loading = system === undefined || pipeline === undefined;

  return (
    <Screen>
      <PageHeader title="Devices" backHref="/" />

      <div style={{ ...cardStyle, backgroundColor: loading ? "#fff" : problems === 0 ? colors.successSoft : colors.warningSoft, display: "flex", alignItems: "center", gap: "12px" }}>
        <Cloud size={24} color={loading ? colors.muted : problems === 0 ? colors.success : "#B45309"} />
        <div>
          <div style={{ fontWeight: 700, color: "var(--text-main)" }}>
            {loading ? "Checking…" : problems === 0 ? "Everything is connected" : `${problems} thing${problems === 1 ? " needs" : "s need"} attention`}
          </div>
          <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
            {loading ? "Connecting to the cloud" : "Cloud (Convex) connected · updates live"}
          </div>
        </div>
      </div>

      <DeviceCard
        icon={<Volume2 size={22} />}
        title="Teddy speaker"
        what="ESP32 that plays reminders and recognised signs"
        state={speakerState}
        detail={lastSeenText(speaker)}
      >
        <div style={{ display: "flex", gap: "8px" }}>
          <input style={{ ...inputStyle, padding: "10px" }} value={speech} maxLength={200} onChange={(e) => setSpeech(e.target.value)} aria-label="What the teddy should say" />
          <button onClick={() => void runSpeakerTest()} style={buttonStyle("primary", { small: true })}>Test</button>
        </div>
        <TestResult text={speakerError ?? speakerProgress?.text ?? null} ok={speakerError ? false : speakerProgress?.ok} />
      </DeviceCard>

      <DeviceCard
        icon={<Camera size={22} />}
        title="Teddy camera"
        what="ESP32-CAM that takes photos for sign to speech"
        state={cameraState}
        detail={lastSeenText(camera)}
      >
        <button onClick={() => void runCameraTest()} disabled={cameraProgress !== null && cameraProgress.ok === undefined} style={buttonStyle("primary", { small: true })}>
          Take test photos
        </button>
        <TestResult text={cameraError ?? cameraProgress?.text ?? null} ok={cameraError ? false : cameraProgress?.ok} />
        {cameraTest && cameraTest.frameUrls.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" }}>
            {cameraTest.frameUrls.map((u, i) =>
              // eslint-disable-next-line @next/next/no-img-element
              u ? <img key={i} src={u} alt={`Test photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "8px" }} /> : null,
            )}
          </div>
        )}
      </DeviceCard>

      <DeviceCard
        icon={<Radio size={22} />}
        title="Cry sensor"
        what="Microphone on the teddy that reports crying"
        state={sensorResult.cry ? (sensorResult.cry.ok ? "ok" : "fail") : "ok"}
        detail={cryHistory?.[0] ? `Last cry reported ${formatWhen(cryHistory[0].timestamp, now)}` : "No cry reported yet"}
      >
        <button onClick={() => void runSensorTest("cry")} disabled={busy === "cry"} style={buttonStyle("secondary", { small: true })}>
          Send a test cry alert
        </button>
        <TestResult text={sensorResult.cry?.text ?? null} ok={sensorResult.cry?.ok} />
      </DeviceCard>

      <DeviceCard
        icon={<AlertTriangle size={22} />}
        title="Fall sensor"
        what="Motion sensor on the teddy that reports falls"
        state={sensorResult.fall ? (sensorResult.fall.ok ? "ok" : "fail") : "ok"}
        detail={fallHistory?.[0] ? `Last fall reported ${formatWhen(fallHistory[0].timestamp, now)}` : "No fall reported yet"}
      >
        <button onClick={() => void runSensorTest("fall")} disabled={busy === "fall"} style={buttonStyle("secondary", { small: true })}>
          Send a test fall alert
        </button>
        <TestResult text={sensorResult.fall?.text ?? null} ok={sensorResult.fall?.ok} />
      </DeviceCard>

      <DeviceCard
        icon={<Hand size={22} />}
        title="Sign recognition service"
        what="Cloud service that reads the sign in the camera's photos"
        state={!pipeline ? "idle" : !pipeline.signServiceConfigured ? "idle" : serviceResult ? (serviceResult.ok ? "ok" : "fail") : "ok"}
        detail={!pipeline ? "Checking…" : pipeline.signServiceConfigured ? "Set up in Convex" : "Not set up yet: deploy it and add SIGN_SERVICE_URL and SIGN_SERVICE_TOKEN in Convex"}
      >
        <button onClick={() => void runServiceTest()} disabled={busy === "service"} style={buttonStyle("secondary", { small: true })}>
          {busy === "service" ? "Checking…" : "Test service"}
        </button>
        <TestResult text={serviceResult?.text ?? null} ok={serviceResult?.ok} />
      </DeviceCard>

      <DeviceCard
        icon={<Activity size={22} />}
        title="Camera trigger (HTTPS + MQTT)"
        what="How the camera hears 'take photos': it checks Convex every second, MQTT is a backup"
        state={mqttState}
        detail={mqttDetail}
      />

      <EmergencyContactCard />
    </Screen>
  );
}

function EmergencyContactCard() {
  const saved = useEmergencyContact();
  const [draft, setDraft] = useState<{ name: string; phone: string } | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  const value = draft ?? saved;

  return (
    <div id="contact" style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px", scrollMarginTop: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 700 }}>
        <Phone size={20} color={colors.primary} /> Emergency contact
      </div>
      <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
        Shown as a &quot;Call&quot; button when a cry or fall alarm goes off. Saved on this phone only.
      </div>
      <input style={inputStyle} placeholder="Name, e.g. Meera (Mother)" value={value.name} onChange={(e) => setDraft({ ...value, name: e.target.value })} />
      <input style={inputStyle} placeholder="Phone, e.g. +91 90000 00000" type="tel" value={value.phone} onChange={(e) => setDraft({ ...value, phone: e.target.value })} />
      <button
        disabled={!draft || !value.phone.trim()}
        onClick={() => {
          saveEmergencyContact(value);
          setDraft(null);
          setSavedNote(true);
          setTimeout(() => setSavedNote(false), 2500);
        }}
        style={{ ...buttonStyle("primary", { small: true }), opacity: !draft || !value.phone.trim() ? 0.5 : 1 }}
      >
        Save contact
      </button>
      {savedNote && <TestResult text="✓ Saved" ok />}
    </div>
  );
}
