"use client";

import React, { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Camera, Loader2, Plus, Smartphone, Trash2, X } from "lucide-react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { PageHeader, Screen, colors, listCardStyle, inputStyle } from "@/components/ui";
import { currentLanguage, t, translate, type Key } from "@/i18n";
import { localize } from "../../../../../convex/language";
import { useTeddyLanguage } from "@/hooks/useTeddyLanguage";

// Examples a sign needs before it is recognised reliably
const GOOD_EXAMPLES = 15;

// The signs that help a child most, to teach before any other
const USEFUL: { name: Key; icon: string; speak: string }[] = [
  { name: "Food", icon: "🍽️", speak: "I want food" },
  { name: "Water", icon: "💧", speak: "I want water" },
  { name: "Toilet", icon: "🚽", speak: "I need the toilet" },
  { name: "Pain", icon: "🤕", speak: "Something hurts" },
  { name: "Help", icon: "🙋", speak: "Please help me" },
];

const card = listCardStyle;
const input = inputStyle;
const smallButton = (color: string): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "6px", minHeight: "44px", padding: "8px 12px", borderRadius: "999px",
  border: "none", backgroundColor: color, color: "#fff", fontSize: "0.92rem", fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
});

// Buttons side by side, always the same width; one alone fills the row
const buttonRow: React.CSSProperties = { display: "grid", gridAutoFlow: "column", gridAutoColumns: "minmax(0, 1fr)", gap: "8px" };

function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  // Convex wraps thrown errors: "[Request ID: …] Server Error Uncaught Error: <message> at handler …"
  const m = msg.match(/Uncaught Error: (.*?)(?:\n|\s+at |$)/);
  return translate(m ? m[1] : msg);
}

export default function SignsPage() {
  const signs = useQuery(api.signs.listSigns);
  const captures = useQuery(api.signCamera.recentCaptures);
  const createSign = useMutation(api.signs.createSign);
  const updateSign = useMutation(api.signs.updateSign);
  const deleteSign = useMutation(api.signs.deleteSign);
  const clearSamples = useMutation(api.signs.clearSamples);
  const importStarter = useMutation(api.signs.importStarterSigns);
  const requestCapture = useMutation(api.signCamera.requestCapture);

  const teddyLanguage = useTeddyLanguage();
  const [open, setOpen] = useState<{ id: Id<"sign_classes">; part: "teach" | "more" } | null>(null);
  const [name, setName] = useState("");
  const [speak, setSpeak] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phoneSign, setPhoneSign] = useState<{ id: Id<"sign_classes">; name: string } | null>(null);
  const [editing, setEditing] = useState<Id<"sign_classes"> | null>(null);
  const [editSpeak, setEditSpeak] = useState("");
  const [scrollTo, setScrollTo] = useState<{ id: Id<"sign_classes"> } | null>(null); // a new object each time, so the same sign scrolls again

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const latestTeach = captures?.find((c) => c.teachSignId);
  const teachingId = latestTeach && ["triggering", "waiting_photos", "collecting", "recognizing"].includes(latestTeach.status)
    ? latestTeach.teachSignId
    : undefined;

  const known = (sign: string) => signs?.find((s) => s.name.trim().toLowerCase() === sign.toLowerCase());
  /** Opens a useful sign for teaching, and adds it first when it isn't there. */
  const teachUseful = ({ name, speak }: (typeof USEFUL)[number]) =>
    void run(async () => {
      const id = known(name)?._id ?? (await createSign({ name, speak }));
      setOpen({ id, part: "teach" });
      setScrollTo({ id });
    });
  // A sign added just now is listed a moment later
  const listed = signs?.some((s) => s._id === scrollTo?.id);
  useEffect(() => {
    if (scrollTo && listed) document.getElementById(`sign-${scrollTo.id}`)?.scrollIntoView({ block: "center" });
  }, [scrollTo, listed]);

  return (
    <Screen>
      <PageHeader title={t("Teddy's signs")} backHref="/teddy-sign" />

      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5 }}>
        {t("Add a sign, then teach it: hold the sign in front of the teddy (or this phone) and record examples. Record 2–3 times, moving the hand a little each time. A sign works as soon as it has examples; {n} or more make it reliable.", { n: GOOD_EXAMPLES })}
      </p>

      {error && (
        <div style={{ ...card, backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "0.9rem", display: "flex", justifyContent: "space-between", gap: "8px" }}>
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label={t("Dismiss")} style={{ background: "none", border: "none", color: "#B91C1C", cursor: "pointer" }}><X size={18} /></button>
        </div>
      )}

      {signs && !USEFUL.every((u) => (known(u.name)?.sampleCount ?? 0) >= GOOD_EXAMPLES) && (
        <section style={card}>
          <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{t("Teach these first")}</h2>
          <p style={{ margin: "2px 0 12px", fontSize: "0.88rem", color: "var(--text-secondary)" }}>{t("They help your child ask for what matters most. Tap one to teach it.")}</p>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${currentLanguage() === "ml" ? 3 : 5}, minmax(0, 1fr))`, gap: "6px" }}>
            {USEFUL.map((u) => {
              const count = known(u.name)?.sampleCount ?? 0;
              const ready = count >= GOOD_EXAMPLES;
              return (
                <button key={u.name} disabled={busy} onClick={() => teachUseful(u)} style={{ minHeight: "76px", padding: "8px 0", borderRadius: "16px", border: "none", backgroundColor: ready ? colors.successSoft : colors.primarySoft, font: "inherit", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-main)", cursor: "pointer" }}>
                  <span aria-hidden style={{ display: "block", fontSize: "1.5rem", lineHeight: 1.3 }}>{u.icon}</span>
                  {t(u.name)}
                  <span style={{ display: "block", fontSize: "0.75rem", fontWeight: 500, color: ready ? "#166534" : "#475569" }}>{ready ? t("Ready") : t("{count} of {all}", { count, all: GOOD_EXAMPLES })}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <form
        style={{ ...card, display: "flex", flexDirection: "column", gap: "10px" }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await createSign({ name, speak: speak || undefined });
            setName("");
            setSpeak("");
          });
        }}
      >
        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{t("New sign")}</div>
        <input style={input} placeholder={t("Sign name, e.g. Water")} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <input style={input} placeholder={t("Teddy says (optional)")} value={speak} maxLength={200} onChange={(e) => setSpeak(e.target.value)} />
        <button type="submit" disabled={busy || !name.trim()} style={{ ...smallButton("#005999"), padding: "12px", opacity: busy || !name.trim() ? 0.5 : 1 }}>
          <Plus size={18} />{" "}{t("Add sign")}
        </button>
      </form>

      {signs === undefined ? (
        <p style={{ color: "var(--text-secondary)" }}>{t("Loading…")}</p>
      ) : signs.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "12px", alignItems: "center" }}>
          {t("No signs yet. Until you add some, the teddy uses its 15 built-in starter signs.")}
          <button disabled={busy} onClick={() => void run(() => importStarter({}))} style={smallButton("#0369A1")}>
            {t("Load the 15 starter signs here to add examples to them")}
          </button>
        </div>
      ) : (
        signs.map((s) => {
          const teaching = teachingId === s._id;
          const part = open?.id === s._id ? open.part : null;
          const toggle = (to: "teach" | "more") => setOpen(part === to ? null : { id: s._id, part: to });
          const says = localize(s.speak, teddyLanguage);
          const ready = s.sampleCount >= GOOD_EXAMPLES;
          const lastTeach = latestTeach?.teachSignId === s._id ? latestTeach : undefined;
          return (
            <div key={s._id} id={`sign-${s._id}`} style={{ ...card, scrollMarginTop: "20px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--text-main)" }}>{translate(s.name)}</div>
                  {editing === s._id ? (
                    <form
                      style={{ display: "flex", gap: "6px", marginTop: "6px" }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          if (editSpeak !== says) await updateSign({ signId: s._id, speak: editSpeak });
                          setEditing(null);
                        });
                      }}
                    >
                      <input style={{ ...input, padding: "8px" }} value={editSpeak} maxLength={200} onChange={(e) => setEditSpeak(e.target.value)} autoFocus />
                      <button type="submit" style={smallButton("#005999")}>{t("Save")}</button>
                    </form>
                  ) : (
                    <button
                      onClick={() => { setEditing(s._id); setEditSpeak(says); }}
                      style={{ background: "none", border: "none", padding: 0, minHeight: "44px", color: "var(--text-secondary)", fontSize: "0.85rem", cursor: "pointer", textAlign: "left" }}
                    >{t("Teddy says: “{speak}” ✎", { speak: says })}</button>
                  )}
                </div>
                <span style={{ flexShrink: 0, textAlign: "right", fontSize: "0.82rem", fontWeight: 700, color: ready ? "#15803D" : "#9A4006" }}>
                  {ready ? t("Ready") : t("Needs more practice")}
                  <span style={{ display: "block", fontWeight: 500, color: "var(--text-secondary)" }}>{t("{count} of {all} examples", { count: s.sampleCount, all: GOOD_EXAMPLES })}</span>
                </span>
              </div>

              <div style={buttonRow}>
                <button aria-expanded={part === "teach"} onClick={() => toggle("teach")} style={smallButton("#005999")}>
                  {teaching ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Plus size={16} />} {teaching ? t("Recording…") : t("Teach")}
                </button>
                <button aria-expanded={part === "more"} onClick={() => toggle("more")} style={{ ...smallButton("rgba(0,89,153,0.1)"), color: colors.primary }}>{t("More")}</button>
              </div>
              {part === "teach" && <div style={buttonRow}>
                <button
                  disabled={busy || teachingId !== undefined}
                  onClick={() => void run(() => requestCapture({ teachSignId: s._id }))}
                  style={{ ...smallButton("#005999"), opacity: busy || teachingId !== undefined ? 0.5 : 1 }}
                >
                  <Camera size={16} />{" "}{t("With teddy")}
                </button>
                <button disabled={busy} onClick={() => setPhoneSign({ id: s._id, name: s.name })} style={smallButton("#0369A1")}>
                  <Smartphone size={16} />{" "}{t("With phone")}
                </button>
              </div>}
              {part === "more" && <div style={buttonRow}>
                {s.sampleCount > 0 && (
                  <button
                    disabled={busy}
                    onClick={() => { if (confirm(t("Remove all examples of “{name}”?", { name: translate(s.name) }))) void run(() => clearSamples({ signId: s._id })); }}
                    style={smallButton("#475569")}
                  >
                    {t("Reset examples")}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => { if (confirm(t("Delete the sign “{name}”?", { name: translate(s.name) }))) void run(() => deleteSign({ signId: s._id })); }}
                  style={smallButton("#B91C1C")}
                >
                  <Trash2 size={16} />{" "}{t("Delete sign")}
                </button>
              </div>}

              {lastTeach && (
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {teaching
                    ? t("Show the sign to the teddy and hold it… {taken}/{all} photos", { taken: lastTeach.frames.length, all: lastTeach.requestedFrames })
                    : lastTeach.status === "failed"
                      ? t("Last recording failed: {error}", { error: translate(lastTeach.error ?? "") })
                      : t("Last recording: {added} of {all} photos added", { added: lastTeach.taughtSamples ?? 0, all: lastTeach.frames.length }) + (lastTeach.reason ? ` (${translate(lastTeach.reason)})` : "")}
                </div>
              )}
            </div>
          );
        })
      )}

      {phoneSign && <PhoneTeacher sign={phoneSign} onClose={() => setPhoneSign(null)} />}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </Screen>
  );
}

// ─── teach with the phone camera (MediaPipe in the browser) ──────────────────

type Sample = { landmarks: { x: number; y: number }[]; aspect: number };
const PHONE_BURST = 10; // examples per recording
const PHONE_GAP_MS = 250;

function PhoneTeacher({ sign, onClose }: { sign: { id: Id<"sign_classes">; name: string }; onClose: () => void }) {
  const addSamples = useMutation(api.signs.addPhoneSamples);
  const videoRef = useRef<HTMLVideoElement>(null);
  const latestRef = useRef<Sample | null>(null);
  const [status, setStatus] = useState(() => t("Starting camera…"));
  const [handVisible, setHandVisible] = useState(false);
  const [recording, setRecording] = useState(false);
  const [saved, setSaved] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let landmarker: { detectForVideo: (v: HTMLVideoElement, t: number) => { landmarks: { x: number; y: number }[][] }; close: () => void } | null = null;

    (async () => {
      try {
        const { FilesetResolver, HandLandmarker } = await import("@mediapipe/tasks-vision");
        const vision = await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.0.1/wasm");
        landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 1,
        });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
        if (cancelled) return;
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        setStatus(t("Show the sign to the camera"));
        let lastTime = -1;
        const loop = () => {
          if (cancelled || !landmarker) return;
          if (video.currentTime !== lastTime && video.videoWidth > 0) {
            lastTime = video.currentTime;
            const res = landmarker.detectForVideo(video, performance.now());
            const hand = res.landmarks?.[0];
            latestRef.current = hand
              ? { landmarks: hand.map((p) => ({ x: p.x, y: p.y })), aspect: video.videoWidth / video.videoHeight }
              : null;
            setHandVisible(Boolean(hand));
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        if (!cancelled) setError(t("Camera or hand model failed to start: {error}", { error: errorText(e) }));
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
    };
  }, []);

  const record = async () => {
    setRecording(true);
    setError(null);
    const samples: Sample[] = [];
    const deadline = Date.now() + PHONE_BURST * PHONE_GAP_MS * 3;
    while (samples.length < PHONE_BURST && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, PHONE_GAP_MS));
      if (latestRef.current) samples.push(latestRef.current);
      setStatus(t("Recording… {taken}/{all}", { taken: samples.length, all: PHONE_BURST }));
    }
    try {
      if (samples.length === 0) throw new Error("No hand seen. Hold the sign in view and try again.");
      const n = await addSamples({ signId: sign.id, samples });
      setSaved((s) => s + n);
      setStatus(t("Saved {n} examples. Record again with the hand slightly moved, or close.", { n }));
    } catch (e) {
      setError(errorText(e));
      setStatus(t("Show the sign to the camera"));
    } finally {
      setRecording(false);
    }
  };

  return (
    // Above the bottom navigation (z-index 1000) so the Record button isn't covered
    <div style={{ position: "fixed", inset: 0, backgroundColor: "#0B0F1A", zIndex: 2000, display: "flex", flexDirection: "column", padding: "16px 16px calc(16px + env(safe-area-inset-bottom))", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff" }}>
        <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>{t("Teach “{name}”", { name: translate(sign.name) })}</div>
        <button onClick={onClose} aria-label={t("Close")} style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }}><X size={26} /></button>
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 0, borderRadius: "16px", overflow: "hidden", backgroundColor: "#000", border: `4px solid ${handVisible ? "#16A34A" : "#64748B"}` }}>
        <video ref={videoRef} playsInline muted style={{ width: "100%", height: "100%", objectFit: "contain", transform: "scaleX(-1)" }} />
      </div>
      <div style={{ color: "#fff", fontSize: "0.95rem", textAlign: "center" }}>
        {error ? <span style={{ color: "#FCA5A5" }}>{error}</span> : status}
        {saved > 0 && <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>{t("{saved} examples saved this session", { saved })}</div>}
      </div>
      <button
        onClick={() => void record()}
        disabled={recording || !handVisible}
        style={{ ...smallButton("#15803D"), padding: "16px", fontSize: "1.05rem", opacity: recording || !handVisible ? 0.5 : 1 }}
      >
        {recording ? <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} /> : <Camera size={20} />}
        {recording ? t("Hold still…") : handVisible ? t("Record examples") : t("No hand in view")}
      </button>
    </div>
  );
}
