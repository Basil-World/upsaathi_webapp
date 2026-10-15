"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Camera, Check, ChevronDown, Hand, ListChecks, Loader2, Volume2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { formatAgo, formatWhen, useNow } from "@/utils/alertDisplay";
import { PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";

// What the user sees while a reading is in progress: 3 steps
const STEPS = ["Taking photos", "Reading the sign", "Teddy speaks"] as const;
const STEP_OF: Record<string, number> = { triggering: 0, waiting_photos: 0, collecting: 0, recognizing: 1 };
const RECENT_MS = 10 * 60_000; // an older result is shown as the idle prompt, not as the current answer
const BUSY_MS = 90_000; // a reading older than this is treated as stuck, so the button comes back

type Capture = NonNullable<ReturnType<typeof useQuery<typeof api.signCamera.recentCaptures>>>[number];

const friendlyError = (e?: string) =>
  !e ? "Something went wrong. Try again."
  : e.includes("did not pick up") ? "The camera didn't respond. Check it's on and connected to Wi-Fi."
  : e.includes("no photos arrived") ? "The camera got the request but sent no photos."
  : e;

export default function TeddySignPage() {
  const now = useNow(1_000);
  const all = useQuery(api.signCamera.recentCaptures);
  const captures = all?.filter((c) => !c.teachSignId); // teaching recordings live on the signs page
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
      setRequestError((e instanceof Error ? e.message : String(e)).replace(/^[\s\S]*Uncaught Error: /, "").split("\n")[0]);
    } finally {
      setRequesting(false);
    }
  };

  return (
    <Screen>
      <PageHeader
        title="Sign to speech"
        backHref="/"
        right={
          <Link href="/teddy-sign/signs" style={buttonStyle("secondary", { small: true })}>
            <ListChecks size={16} /> Signs
          </Link>
        }
      />

      <div style={{ ...cardStyle, padding: "28px 20px", minHeight: "230px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", gap: "8px" }}>
        {reading ? (
          <Progress step={step!} capture={latest!} now={now} />
        ) : latest && now - latest.createdAt < RECENT_MS ? (
          <Result capture={latest} now={now} />
        ) : captures === undefined ? (
          <Loader2 size={24} color={colors.muted} style={{ animation: "spin 1s linear infinite" }} />
        ) : (
          <Idle />
        )}
      </div>

      <button
        onClick={readSign}
        disabled={busy}
        style={{ ...buttonStyle("primary", { full: true }), padding: "18px", fontSize: "1.05rem", opacity: busy ? 0.6 : 1, cursor: busy ? "default" : "pointer" }}
      >
        {busy ? <Loader2 size={22} style={{ animation: "spin 1s linear infinite" }} /> : <Camera size={22} />}
        {busy ? "Reading…" : "Read sign"}
      </button>
      {requestError && <p style={{ margin: 0, color: colors.danger, fontSize: "0.85rem", textAlign: "center" }}>{requestError}</p>}
      <p style={{ margin: 0, color: colors.muted, fontSize: "0.8rem", textAlign: "center" }}>
        Hold the sign 30–50 cm from the teddy, hand and wrist in view. Keep this app open.
      </p>

      {latest && latest.frameUrls.some(Boolean) && (
        <Collapsible label={`Photos (${latest.frameUrls.filter(Boolean).length})`} open={showPhotos} onToggle={() => setShowPhotos(!showPhotos)}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "6px" }}>
            {latest.frameUrls.map((url, i) =>
              url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={url} alt={`Photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "8px", backgroundColor: "#eee" }} />
              ) : null,
            )}
          </div>
        </Collapsible>
      )}

      {captures && captures.length > 1 && (
        <Collapsible label="Earlier readings" open={showEarlier} onToggle={() => setShowEarlier(!showEarlier)}>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
            {captures.slice(1, 8).map((c) => (
              <li key={c._id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", color: "var(--text-main)" }}>
                <span>{c.sign ?? (c.status === "failed" ? "Failed" : c.status === "done" ? "Not recognised" : "In progress")}</span>
                <span style={{ color: "var(--text-secondary)" }}>{now - c.createdAt < 3_600_000 ? formatAgo(c.createdAt, now) : formatWhen(c.createdAt, now)}</span>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </Screen>
  );
}

function Idle() {
  return (
    <>
      <Hand size={44} color={colors.primary} />
      <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--text-main)" }}>Show a sign to the teddy</div>
      <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>Tap Read sign and the teddy will say it out loud.</div>
    </>
  );
}

function Progress({ step, capture, now }: { step: number; capture: Capture; now: number }) {
  const onPhone = capture.status === "recognizing" && capture.phoneClaimedAt !== undefined && capture.phoneError === undefined;
  return (
    <>
      <Loader2 size={40} color={colors.primary} style={{ animation: "spin 1s linear infinite" }} />
      <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--text-main)", marginTop: "4px" }}>
        {step === 0 ? (capture.frames.length > 0 ? `Receiving photos ${capture.frames.length}/${capture.requestedFrames}` : "Waiting for the camera…") : onPhone ? "Reading on this phone…" : "Reading the sign…"}
      </div>
      <div style={{ display: "flex", gap: "6px", marginTop: "8px" }}>
        {STEPS.map((label, i) => (
          <div key={label} title={label} style={{ width: "44px", height: "6px", borderRadius: "3px", backgroundColor: i <= step ? colors.primary : colors.border }} />
        ))}
      </div>
      <div style={{ fontSize: "0.8rem", color: colors.muted }}>{STEPS[step]} · {Math.round((now - capture.createdAt) / 1000)}s</div>
    </>
  );
}

function Result({ capture: c, now }: { capture: Capture; now: number }) {
  const ago = <div style={{ fontSize: "0.75rem", color: colors.muted, marginTop: "6px" }}>{formatAgo(c.createdAt, now)}</div>;
  if (c.sign) {
    return (
      <>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", backgroundColor: colors.successSoft, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Check size={22} color={colors.success} />
        </div>
        <div style={{ fontSize: "2.4rem", fontWeight: 800, color: "var(--text-main)", lineHeight: 1.1 }}>{c.sign}</div>
        {c.speechCommandId && (
          <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: colors.primary, fontSize: "0.9rem" }}>
            <Volume2 size={16} /> Teddy says “{c.spoken ?? c.sign}”
          </div>
        )}
        <div style={{ fontSize: "0.75rem", color: colors.muted }}>{Math.round((c.confidence ?? 0) * 100)}% sure · {c.votes}/{c.frames.length} photos agree</div>
        {ago}
      </>
    );
  }
  const failed = c.status === "failed";
  return (
    <>
      <Hand size={40} color={failed ? colors.danger : colors.warning} />
      <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--text-main)" }}>{failed ? "Couldn’t read the sign" : "No sign recognised"}</div>
      <div style={{ fontSize: "0.88rem", color: "var(--text-secondary)", maxWidth: "280px" }}>
        {failed ? friendlyError(c.error) : c.reason ? `${c.reason.charAt(0).toUpperCase()}${c.reason.slice(1)}.` : "Try again with the hand clearly in view."}
      </div>
      {!failed && <div style={{ fontSize: "0.8rem", color: colors.muted }}>Tip: whole hand in the middle, light in front of it.</div>}
      {ago}
    </>
  );
}

function Collapsible(props: { label: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <div style={{ ...cardStyle, padding: "12px 16px" }}>
      <button onClick={props.onToggle} style={{ all: "unset", cursor: "pointer", display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", fontWeight: 600, color: "var(--text-main)", fontSize: "0.95rem" }}>
        {props.label}
        <ChevronDown size={18} style={{ transform: props.open ? "rotate(180deg)" : undefined, transition: "transform 0.2s" }} />
      </button>
      {props.open && <div style={{ marginTop: "12px" }}>{props.children}</div>}
    </div>
  );
}
