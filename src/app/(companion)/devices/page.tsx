"use client";

import React, { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { AlertTriangle, Camera, Hand, MapPin, Radio, Volume2 } from "lucide-react";
import { SPEAKER_TEST } from "../../../../convex/language";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { formatAgo, formatWhen, useNow } from "@/utils/alertDisplay";
import { locationStatus } from "@/utils/locationDisplay";
import { TEDDY_ONLINE_MS, findTeddy } from "@/utils/teddyStatus";
import { TopIcons } from "@/components/TopIcons";
import { Contained, PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";
import { t, translate } from "@/i18n";

const ONLINE_MS = 30_000; // camera, which checks in every ~1 s

type State = "ok" | "fail" | "idle";
const DOT: Record<State, string> = { ok: colors.success, fail: colors.danger, idle: "#94A3B8" };
type Result = { text: string; ok?: boolean } | null;

function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.match(/Uncaught Error: (.*?)(?:\n|\s+at |$)/)?.[1] ?? msg;
}

function Row(props: {
  icon: React.ReactNode;
  name: string;
  state: State;
  status: string;
  onTest?: () => void;
  testing?: boolean;
  result?: Result;
  children?: React.ReactNode;
}) {
  const r = props.result;
  return (
    <div style={{ padding: "14px 0", borderTop: `1px solid ${colors.border}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <div style={{ color: colors.primary, display: "flex", flexShrink: 0 }}>{props.icon}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{props.name}</div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: DOT[props.state], flexShrink: 0 }} />
            <span style={{ minWidth: 0 }}>{props.status}</span>
          </div>
        </div>
        {props.onTest && (
          <button onClick={props.onTest} disabled={props.testing} style={{ ...buttonStyle("secondary", { small: true }), opacity: props.testing ? 0.6 : 1 }}>
            {props.testing ? "…" : t("Test")}
          </button>
        )}
      </div>
      {r && (
        <div style={{ marginTop: "8px", marginLeft: "34px", fontSize: "0.82rem", color: r.ok === undefined ? "var(--text-secondary)" : r.ok ? colors.success : colors.danger }}>
          {r.text}
        </div>
      )}
      {props.children}
    </div>
  );
}

function GpsRow({ now }: { now: number }) {
  const gps = locationStatus(useQuery(api.location.getLatest), now);
  return <Row icon={<MapPin size={22} />} name={t("GPS")} state={gps.state} status={gps.text} />;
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
  const testSensorEndpoint = useAction(api.health.testSensorEndpoint);

  const [speakerCmd, setSpeakerCmd] = useState<Id<"hardware_commands"> | null>(null);
  const [cameraTestId, setCameraTestId] = useState<Id<"sign_captures"> | null>(null);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const command = useQuery(api.health.getCommand, speakerCmd ? { id: speakerCmd } : "skip");
  const cameraTest = cameraTestId ? captures?.find((c) => c._id === cameraTestId) : undefined;
  const setResult = (key: string, r: Result) => setResults((prev) => ({ ...prev, [key]: r }));

  const devices = system?.devices ?? [];
  const latest = (pred: (d: (typeof devices)[number]) => boolean) =>
    devices.filter(pred).sort((a, b) => b.lastSeen - a.lastSeen)[0];
  const speaker = findTeddy(devices);
  const camera = latest((d) => d.source === "camera-trigger");
  const isOnline = (d: { lastSeen: number }) => now - d.lastSeen < (d === speaker ? TEDDY_ONLINE_MS : ONLINE_MS);
  const deviceState = (d?: { lastSeen: number }): State => (!d ? "idle" : isOnline(d) ? "ok" : "fail");
  const deviceStatus = (d?: { lastSeen: number }) =>
    !d ? t("Never connected") : isOnline(d) ? t("Online") : t("Offline · seen {ago}", { ago: formatAgo(d.lastSeen, now) });
  // The cry and fall sensors are on the same teddy board as the speaker (teddy-esp32),
  // so they're only working while that board is checking in.
  const teddyState = deviceState(speaker);
  const sensorStatus = (last: string) =>
    teddyState === "ok" ? last : `${t(!speaker ? "Teddy never connected" : "Teddy offline")} · ${last.charAt(0).toLowerCase()}${last.slice(1)}`;

  // ── tests
  const run = async (key: string, fn: () => Promise<Result>) => {
    setBusy(key);
    setResult(key, null);
    try {
      setResult(key, await fn());
    } catch (e) {
      setResult(key, { text: translate(errorText(e)), ok: false });
    } finally {
      setBusy(null);
    }
  };

  const speakerResult: Result = !speakerCmd
    ? results.speaker ?? null
    : command === undefined
      ? { text: t("Sending…") }
      : command === null
        ? { text: t("The test message was cancelled before the teddy played it"), ok: false }
          : command.status === "failed"
          ? { text: t("Couldn't make the speech"), ok: false }
          : command.status === "expired"
            ? { text: t("The teddy didn't pick it up within 15 minutes. Is it on and connected to Wi-Fi?"), ok: false }
            : command.ackedAt
              ? { text: t("✓ Played. Did you hear it?"), ok: true }
              : command.sentAt
                ? { text: t("✓ Teddy is playing it"), ok: true }
                : deviceState(speaker) === "ok"
                  ? { text: t("Waiting for the teddy…") }
                  : { text: t("Teddy is offline. It will play when it reconnects (gives up after 15 min).") };

  // Busy until the teddy takes the message or the server gives up on it, so tests don't pile up
  const speakerWaiting =
    busy === "speaker" ||
    (speakerCmd !== null && (command === undefined || (command !== null && !command.sentAt && command.status !== "failed" && command.status !== "expired")));

  const takingPhotos = cameraTest !== undefined && ["triggering", "waiting_photos", "collecting"].includes(cameraTest.status);
  const cameraResult: Result = !cameraTest
    ? results.camera ?? null
    : takingPhotos
      ? { text: t("Taking photos… {taken}/{all}", { taken: cameraTest.frames.length, all: cameraTest.requestedFrames }) }
      : cameraTest.frames.length > 0
        ? { text: t("✓ {n} photos received", { n: cameraTest.frames.length }), ok: true }
        : { text: t("No photos arrived"), ok: false };

  const sensorTest = (kind: "cry" | "fall") =>
    run(kind, async () => {
      const r = await testSensorEndpoint({ kind });
      return { text: r.ok ? t("✓ The alert service works. This doesn't test the teddy's own sensor.") : r.detail, ok: r.ok };
    });

  // "Set up" only means the address and token are saved in Convex. It shows green
  // only after a Test reaches the service.
  const serviceTested = results.service?.ok;
  const serviceState: State = !pipeline?.signServiceConfigured ? "idle" : serviceTested === true ? "ok" : serviceTested === false ? "fail" : "idle";
  const serviceStatus = t(
    !pipeline
      ? "Checking…"
      : !pipeline.signServiceConfigured
        ? "Not set up"
        : serviceTested === true
          ? "Online"
          : serviceTested === false
            ? "Not responding"
            : "Set up · tap Test to check it",
  );
  const problems =
    [deviceState(speaker), deviceState(camera)].filter((s) => s !== "ok").length +
    (pipeline && (!pipeline.signServiceConfigured || serviceTested === false) ? 1 : 0);
  const loading = system === undefined || pipeline === undefined;

  return (
    <Screen>
      <PageHeader title={t("Devices")} tab right={<TopIcons />} />

      <div style={{ ...cardStyle, padding: "4px 16px" }}>
        <div style={{ padding: "12px 0", fontWeight: 700, color: loading ? colors.muted : problems === 0 ? colors.success : "#9A4006" }}>
          {loading ? t("Checking…") : problems === 0 ? t("All connected") : problems === 1 ? t("1 needs attention") : t("{problems} need attention", { problems })}
        </div>

        {(teddyState === "fail" || (teddyState === "idle" && !loading)) && (
          <ol style={{ margin: "0 0 12px", padding: "12px 14px 12px 32px", borderRadius: "14px", backgroundColor: colors.warningSoft, color: "#78350F", fontSize: "0.9rem" }}>
            <li>{t("Check that the teddy is switched on and charged.")}</li>
            <li>{t("Check that your home Wi-Fi works.")}</li>
            <li>{t("Move the teddy closer to the router and wait a minute.")}</li>
          </ol>
        )}
        <Row
          icon={<Volume2 size={22} />}
          name={t("Speaker")}
          state={deviceState(speaker)}
          status={deviceStatus(speaker)}
          testing={speakerWaiting}
          onTest={() => {
            setSpeakerCmd(null);
            void run("speaker", async () => {
              setSpeakerCmd(await sendTestSound({ payload: SPEAKER_TEST }));
              return null;
            });
          }}
          result={speakerResult}
        />

        <Row
          icon={<Camera size={22} />}
          name={t("Camera")}
          state={deviceState(camera)}
          status={deviceStatus(camera)}
          testing={takingPhotos}
          onTest={() => {
            setCameraTestId(null);
            void run("camera", async () => {
              setCameraTestId(await requestCapture({ frames: 3 }));
              return null;
            });
          }}
          result={cameraResult}
        >
          {cameraTest && cameraTest.frameUrls.some(Boolean) && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px", marginTop: "8px", marginLeft: "34px" }}>
              {cameraTest.frameUrls.map((u, i) =>
                // eslint-disable-next-line @next/next/no-img-element
                u ? <img key={i} src={u} alt={t("Test photo {n}", { n: i + 1 })} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "8px" }} /> : null,
              )}
            </div>
          )}
        </Row>

        <Row
          icon={<Radio size={22} />}
          name={t("Cry sensor")}
          state={teddyState}
          status={sensorStatus(cryHistory?.[0] ? t("Last cry {when}", { when: formatWhen(cryHistory[0].timestamp, now) }) : t("No cries yet"))}
          testing={busy === "cry"}
          onTest={() => void sensorTest("cry")}
          result={results.cry ?? null}
        />

        <Row
          icon={<AlertTriangle size={22} />}
          name={t("Fall sensor")}
          state={teddyState}
          status={sensorStatus(fallHistory?.[0] ? t("Last fall {when}", { when: formatWhen(fallHistory[0].timestamp, now) }) : t("No falls yet"))}
          testing={busy === "fall"}
          onTest={() => void sensorTest("fall")}
          result={results.fall ?? null}
        />

        <Contained fallback={<Row icon={<MapPin size={22} />} name={t("GPS")} state="idle" status={t("Not available right now")} />}>
          <GpsRow now={now} />
        </Contained>

        <Row
          icon={<Hand size={22} />}
          name={t("Sign service")}
          state={serviceState}
          status={serviceStatus}
          testing={busy === "service"}
          onTest={() =>
            void run("service", async () => {
              if (!pipeline?.signServiceConfigured) return { text: t("Not set up yet"), ok: false };
              const r = await checkSignService({});
              return { text: r.ok ? `✓ ${translate(r.detail)}` : r.detail, ok: r.ok };
            })
          }
          result={results.service ?? null}
        />
      </div>

    </Screen>
  );
}
