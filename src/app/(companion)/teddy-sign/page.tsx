"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Camera, CameraOff, Check, ChevronDown, ChevronRight, Hand, Images, ListChecks, Loader2, ScanLine, Smartphone, Volume2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { formatAgo, formatWhen, useNow } from "@/utils/alertDisplay";
import { say } from "@/utils/voice";
import { PageHeader, Screen, buttonStyle, cardStyle, colors, listCardStyle } from "@/components/ui";
import { t, translate, type Key } from "@/i18n";

// The same three steps explain the page before a reading and show how far a reading is
const STEPS: { label: Key; icon: typeof Hand }[] = [
  { label: "Show a sign", icon: Hand },
  { label: "App reads it", icon: ScanLine },
  { label: "Teddy says it", icon: Volume2 },
];
const STEP_OF: Record<string, number> = { triggering: 0, waiting_photos: 0, collecting: 0, recognizing: 1 };
const RECENT_MS = 10 * 60_000; // an older result is shown as the idle prompt, not as the current answer
const CAMERA_ONLINE_MS = 30_000;
const BUSY_MS = 90_000; // a reading older than this is treated as stuck, so the button comes back

type Capture = NonNullable<ReturnType<typeof useQuery<typeof api.signCamera.recentCaptures>>>[number];

const friendlyError = (e?: string) => translate(
  !e ? "Something went wrong. Try again."
  : e.includes("did not pick up") ? "The camera didn't respond. Check it's on and connected to Wi-Fi."
  : e.includes("no photos arrived") ? "The camera got the request but sent no photos."
  : e);

const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function TeddySignPage() {
  const now = useNow(1_000);
  const all = useQuery(api.signCamera.recentCaptures);
  const captures = all?.filter((c) => !c.teachSignId); // teaching recordings live on the signs page
  const camera = useQuery(api.health.getSystemStatus)?.devices.filter((d) => d.source === "camera-trigger").sort((a, b) => b.lastSeen - a.lastSeen);
  const cameraOff = camera !== undefined && !(camera[0] && now - camera[0].lastSeen < CAMERA_ONLINE_MS);
  const requestCapture = useMutation(api.signCamera.requestCapture);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [showPhotos, setShowPhotos] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);

  const latest = captures?.[0];
  const step = latest ? STEP_OF[latest.status] : undefined;
  const reading = step !== undefined && now - latest!.createdAt < BUSY_MS;
  const busy = requesting || reading;

  const readSign = async () => {
    setRequesting(true);
    setRequestError(null);
    setShowPhotos(false);
    try {
      await requestCapture({});
    } catch (e) {
      setRequestError(translate((e instanceof Error ? e.message : String(e)).replace(/^[\s\S]*Uncaught Error: /, "").split("\n")[0]));
    } finally {
      setRequesting(false);
    }
  };

  const recent = latest && now - latest.createdAt < RECENT_MS ? latest : undefined;
  const photos = !reading && recent ? recent.frameUrls.filter((u): u is string => Boolean(u)) : [];
  const earlier = captures?.slice(recent || reading ? 1 : 0) ?? [];

  return (
    <Screen>
      <PageHeader title={t("Sign to speech")} backHref="/" />

      <section aria-label={t("Read a sign")} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "18px" }}>
        <div style={{ minHeight: "132px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: "8px" }}>
          {reading ? (
            <Reading capture={latest!} step={step!} now={now} />
          ) : recent ? (
            <Result capture={recent} now={now} />
          ) : captures === undefined ? (
            <Loader2 aria-label={t("Loading")} size={24} color={colors.muted} style={spin} />
          ) : (
            <>
              <h2 style={titleStyle}>{t("Show a sign to the teddy")}</h2>
              <p style={textStyle}>{t("Hold your hand 30 to 50 cm from the teddy, with the wrist in view.")}</p>
            </>
          )}
        </div>

        {(reading || !recent) && captures !== undefined && <Steps current={reading ? step! : undefined} />}

        {cameraOff && !busy && (
          <Link href="/devices" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 14px", borderRadius: "18px", backgroundColor: colors.warningSoft, color: "#78350F", textDecoration: "none", fontSize: "0.9rem", lineHeight: 1.35 }}>
            <CameraOff aria-hidden size={20} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>
              <strong style={{ display: "block" }}>{t("The teddy's camera is off")}</strong>
              {camera[0] ? `${t("Last seen {ago}.", { ago: formatAgo(camera[0].lastSeen, now) })} ` : ""}{t("Switch it on first.")}
            </span>
            <ChevronRight aria-hidden size={18} style={{ flexShrink: 0 }} />
          </Link>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <button onClick={readSign} disabled={busy} style={{ ...buttonStyle("primary", { full: true }), minHeight: "56px", fontSize: "1.05rem", opacity: busy ? 0.6 : 1, cursor: busy ? "default" : "pointer" }}>
            {busy ? <Loader2 aria-hidden size={22} style={spin} /> : <Camera aria-hidden size={22} />}
            {busy ? t("Reading…") : recent ? (recent.sign ? t("Read another sign") : t("Try again")) : t("Read sign")}
          </button>
          {!reading && recent && (recent.sign || photos.length > 0) && (
            <div style={{ display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)", gap: "10px" }}>
              {recent.sign && (
                <button onClick={() => void say(recent.spoken ?? recent.sign!)} style={halfButton}>
                  <Smartphone aria-hidden size={18} />{" "}{t("Say on phone")}
                </button>
              )}
              {photos.length > 0 && (
                <button aria-expanded={showPhotos} onClick={() => setShowPhotos(!showPhotos)} style={halfButton}>
                  <Images aria-hidden size={18} /> {showPhotos ? t("Hide photos") : t("See photos")}
                </button>
              )}
            </div>
          )}
          {requestError && <p role="alert" style={{ margin: 0, color: colors.danger, fontSize: "0.88rem", textAlign: "center" }}>{requestError}</p>}
        </div>

        {showPhotos && photos.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
            {photos.map((url, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={url} src={url} alt={t("Photo {n}", { n: i + 1 })} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "14px", backgroundColor: "#E2E8F0" }} />
            ))}
          </div>
        )}
      </section>

      <Link href="/teddy-sign/signs" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "14px", padding: "14px 18px", color: "var(--text-main)", textDecoration: "none" }}>
        <span aria-hidden style={{ ...circle, backgroundColor: colors.primarySoft, color: colors.primary }}><ListChecks size={22} /></span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ display: "block" }}>{t("Teddy's signs")}</strong>
          <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>{t("See them, or teach a new one")}</span>
        </span>
        <ChevronRight aria-hidden size={20} color={colors.muted} />
      </Link>

      {earlier.length > 0 && (
        <section style={{ ...listCardStyle, padding: "6px 18px" }}>
          <h2 style={{ margin: 0, fontSize: "1rem" }}>
            <button aria-expanded={showEarlier} onClick={() => setShowEarlier(!showEarlier)} style={{ background: "none", border: "none", font: "inherit", color: "inherit", cursor: "pointer", display: "flex", width: "100%", minHeight: "48px", alignItems: "center", justifyContent: "space-between" }}>
              {t("Earlier signs")}
              <ChevronDown aria-hidden size={20} color={colors.muted} style={{ transform: showEarlier ? "rotate(180deg)" : undefined, transition: "transform 0.2s" }} />
            </button>
          </h2>
          {showEarlier && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {earlier.slice(0, 7).map((c) => (
                <li key={c._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", minHeight: "46px", borderTop: `1px solid ${colors.border}`, fontSize: "0.92rem" }}>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere", fontWeight: c.sign ? 600 : 400, color: c.sign ? "var(--text-main)" : "var(--text-secondary)" }}>{c.sign ? translate(c.sign) : (c.status === "done" ? t("Not recognised") : t("Couldn't read"))}</span>
                  <span style={{ flexShrink: 0, color: "var(--text-secondary)" }}>{now - c.createdAt < 3_600_000 ? formatAgo(c.createdAt, now) : formatWhen(c.createdAt, now)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </Screen>
  );
}

const spin: React.CSSProperties = { animation: "spin 1s linear infinite" };
const titleStyle: React.CSSProperties = { margin: 0, fontSize: "1.3rem", fontWeight: 700, lineHeight: 1.25, color: "var(--text-main)" };
const textStyle: React.CSSProperties = { margin: 0, fontSize: "0.92rem", color: "var(--text-secondary)", maxWidth: "280px" };
const halfButton: React.CSSProperties = { ...buttonStyle("secondary", { full: true }), padding: "10px 8px", minHeight: "48px", fontSize: "0.92rem" };
const circle: React.CSSProperties = { width: "44px", height: "44px", borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0 };

function Steps({ current }: { current?: number }) {
  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px" }}>
      {STEPS.map(({ label, icon: Icon }, i) => {
        const done = current !== undefined && i < current;
        const active = i === current;
        return (
          <li key={label} aria-current={active ? "step" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "6px", textAlign: "center", fontSize: "0.82rem", lineHeight: 1.25, fontWeight: active ? 700 : 500, color: "var(--text-main)" }}>
            <span aria-hidden style={{ ...circle, backgroundColor: done ? colors.success : active ? colors.primary : colors.primarySoft, color: done || active ? "#fff" : colors.primary }}>
              {done ? <Check size={22} /> : active ? <Loader2 size={22} style={spin} /> : <Icon size={22} />}
            </span>
            {t(label)}
          </li>
        );
      })}
    </ol>
  );
}

function Reading({ capture, step, now }: { capture: Capture; step: number; now: number }) {
  const taken = capture.frames.length;
  return (
    <>
      <h2 style={titleStyle}><span role="status">{step === 0 ? t("Hold the sign still") : t("Reading the sign…")}</span></h2>
      <p style={textStyle}>
        {step > 0 ? t("You can lower your hand. Keep this app open.") : taken > 0 ? t("Photo {taken} of {all}", { taken, all: capture.requestedFrames }) : t("Waiting for the teddy's camera…")}
      </p>
      <p style={{ margin: 0, fontSize: "0.82rem", color: colors.muted }}>{t("{seconds} seconds", { seconds: Math.max(0, Math.round((now - capture.createdAt) / 1000)) })}</p>
    </>
  );
}

function Result({ capture: c, now }: { capture: Capture; now: number }) {
  const speech = useQuery(api.health.getCommand, c.speechCommandId ? { id: c.speechCommandId } : "skip");
  const silent = speech === null || ["failed", "expired", "cancelled"].includes(speech?.status ?? "");
  const small: React.CSSProperties = { margin: 0, fontSize: "0.82rem", color: colors.muted };
  if (c.sign) {
    const text = c.spoken ?? c.sign;
    return (
      <>
        <h2 style={{ ...titleStyle, fontSize: c.sign.length > 24 ? "1.5rem" : c.sign.length > 11 ? "2rem" : "2.8rem", fontWeight: 800, lineHeight: 1.1, overflowWrap: "anywhere" }}><span role="status">{translate(c.sign)}</span></h2>
        {c.speechCommandId && (
          <p style={{ ...textStyle, display: "flex", alignItems: "center", gap: "8px", color: silent ? "#9A4006" : colors.primary, fontWeight: 600 }}>
            <Volume2 aria-hidden size={18} style={{ flexShrink: 0 }} />
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{silent ? t("The teddy couldn't say it") : speech?.ackedAt ? t("Teddy said “{text}”", { text }) : t("Teddy says “{text}”", { text })}</span>
          </p>
        )}
        <p style={small}>{t("{percent}% sure · {votes} of {all} photos agree · {ago}", { percent: Math.round((c.confidence ?? 0) * 100), votes: c.votes ?? 0, all: c.frames.length, ago: formatAgo(c.createdAt, now) })}</p>
      </>
    );
  }
  const failed = c.status !== "done";
  return (
    <>
      <span aria-hidden style={{ ...circle, backgroundColor: failed ? colors.dangerSoft : colors.warningSoft, color: failed ? colors.danger : "#9A4006" }}><Hand size={22} /></span>
      <h2 style={titleStyle}><span role="status">{failed ? t("Couldn’t read the sign") : t("No sign recognised")}</span></h2>
      <p style={textStyle}>
        {failed ? friendlyError(c.error) : `${c.reason ? `${upperFirst(translate(c.reason))}. ` : ""}${t("Keep the whole hand in the middle, with light on it.")}`}
      </p>
      <p style={small}>{formatAgo(c.createdAt, now)}</p>
    </>
  );
}
