"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, Camera, Loader2, Plus, Smartphone, Trash2, X } from "lucide-react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";

// Examples a sign needs before it is recognised reliably
const GOOD_EXAMPLES = 15;
const MIN_EXAMPLES = 5;

const card: React.CSSProperties = {
  backgroundColor: "var(--card-bg, #fff)", borderRadius: "20px", padding: "16px",
  boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
};
const input: React.CSSProperties = {
  width: "100%", padding: "12px", borderRadius: "12px", border: "1px solid #E2E8F0", fontSize: "1rem",
  boxSizing: "border-box", backgroundColor: "var(--bg-main, #fff)", color: "var(--text-main)",
};
const smallButton = (color: string): React.CSSProperties => ({
  display: "inline-flex", alignItems: "center", gap: "6px", padding: "8px 12px", borderRadius: "12px",
  border: "none", backgroundColor: color, color: "#fff", fontSize: "0.85rem", fontWeight: 600, cursor: "pointer",
});

function errorText(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  // Convex wraps thrown errors: "[Request ID: …] Server Error Uncaught Error: <message> at handler …"
  const m = msg.match(/Uncaught Error: (.*?)(?:\n|\s+at |$)/);
  return m ? m[1] : msg;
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

  const [name, setName] = useState("");
  const [speak, setSpeak] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phoneSign, setPhoneSign] = useState<{ id: Id<"sign_classes">; name: string } | null>(null);
  const [editing, setEditing] = useState<Id<"sign_classes"> | null>(null);
  const [editSpeak, setEditSpeak] = useState("");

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

  return (
    <div style={{ padding: "20px", paddingBottom: "120px", minHeight: "100vh", backgroundColor: "var(--bg-main)", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        <Link href="/teddy-sign" aria-label="Back" style={{ color: "var(--text-main)", display: "flex" }}>
          <ArrowLeft size={24} />
        </Link>
        <h1 style={{ margin: 0, fontSize: "1.5rem", color: "var(--text-main)" }}>Teddy&apos;s signs</h1>
      </div>

      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5 }}>
        Add a sign, then teach it: hold the sign in front of the teddy (or this phone) and record examples.
        Record 2–3 times, moving the hand a little each time. A sign works as soon as it has examples;
        {" "}{GOOD_EXAMPLES}+ makes it reliable.
      </p>

      {error && (
        <div style={{ ...card, backgroundColor: "#FEF2F2", color: "#B91C1C", fontSize: "0.9rem", display: "flex", justifyContent: "space-between", gap: "8px" }}>
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss" style={{ background: "none", border: "none", color: "#B91C1C", cursor: "pointer" }}><X size={18} /></button>
        </div>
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
        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>New sign</div>
        <input style={input} placeholder="Sign name, e.g. Water" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <input style={input} placeholder="Teddy says, e.g. I want water (optional)" value={speak} maxLength={200} onChange={(e) => setSpeak(e.target.value)} />
        <button type="submit" disabled={busy || !name.trim()} style={{ ...smallButton("#4F46E5"), justifyContent: "center", padding: "12px", opacity: busy || !name.trim() ? 0.5 : 1 }}>
          <Plus size={18} /> Add sign
        </button>
      </form>

      {signs === undefined ? (
        <p style={{ color: "var(--text-secondary)" }}>Loading…</p>
      ) : signs.length === 0 ? (
        <div style={{ ...card, textAlign: "center", color: "var(--text-secondary)", display: "flex", flexDirection: "column", gap: "12px", alignItems: "center" }}>
          No signs yet. Until you add some, the teddy uses its 16 built-in starter signs.
          <button disabled={busy} onClick={() => void run(() => importStarter({}))} style={smallButton("#0EA5E9")}>
            Load the 16 starter signs here to add examples to them
          </button>
        </div>
      ) : (
        signs.map((s) => {
          const teaching = teachingId === s._id;
          const colour = s.sampleCount >= GOOD_EXAMPLES ? "#16A34A" : s.sampleCount >= MIN_EXAMPLES ? "#F59E0B" : "#DC2626";
          const lastTeach = latestTeach?.teachSignId === s._id ? latestTeach : undefined;
          return (
            <div key={s._id} style={{ ...card, display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "8px" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "1.1rem", color: "var(--text-main)" }}>{s.name}</div>
                  {editing === s._id ? (
                    <form
                      style={{ display: "flex", gap: "6px", marginTop: "6px" }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        void run(async () => {
                          await updateSign({ signId: s._id, speak: editSpeak });
                          setEditing(null);
                        });
                      }}
                    >
                      <input style={{ ...input, padding: "8px" }} value={editSpeak} maxLength={200} onChange={(e) => setEditSpeak(e.target.value)} autoFocus />
                      <button type="submit" style={smallButton("#4F46E5")}>Save</button>
                    </form>
                  ) : (
                    <button
                      onClick={() => { setEditing(s._id); setEditSpeak(s.speak); }}
                      style={{ background: "none", border: "none", padding: 0, marginTop: "2px", color: "var(--text-secondary)", fontSize: "0.85rem", cursor: "pointer", textAlign: "left" }}
                    >
                      Teddy says: “{s.speak}” ✎
                    </button>
                  )}
                </div>
                <span style={{ flexShrink: 0, fontSize: "0.8rem", fontWeight: 700, color: colour }}>
                  {s.sampleCount} example{s.sampleCount === 1 ? "" : "s"}
                </span>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                <button
                  disabled={busy || teachingId !== undefined}
                  onClick={() => void run(() => requestCapture({ teachSignId: s._id }))}
                  style={{ ...smallButton("#4F46E5"), opacity: busy || teachingId !== undefined ? 0.5 : 1 }}
                >
                  {teaching ? <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} /> : <Camera size={16} />}
                  {teaching ? "Teddy is recording…" : "Teach with teddy"}
                </button>
                <button disabled={busy} onClick={() => setPhoneSign({ id: s._id, name: s.name })} style={smallButton("#0EA5E9")}>
                  <Smartphone size={16} /> Teach with phone
                </button>
                {s.sampleCount > 0 && (
                  <button
                    disabled={busy}
                    onClick={() => { if (confirm(`Remove all examples of "${s.name}"?`)) void run(() => clearSamples({ signId: s._id })); }}
                    style={smallButton("#94A3B8")}
                  >
                    Reset examples
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => { if (confirm(`Delete the sign "${s.name}"?`)) void run(() => deleteSign({ signId: s._id })); }}
                  style={smallButton("#DC2626")}
                  aria-label={`Delete ${s.name}`}
                >
                  <Trash2 size={16} />
                </button>
              </div>

              {lastTeach && (
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {teaching
                    ? `Show the sign to the teddy and hold it… ${lastTeach.frames.length}/${lastTeach.requestedFrames} photos`
                    : lastTeach.status === "failed"
                      ? `Last recording failed: ${lastTeach.error}`
                      : `Last recording: ${lastTeach.taughtSamples ?? 0} of ${lastTeach.frames.length} photos added${lastTeach.reason ? ` (${lastTeach.reason})` : ""}`}
                </div>
              )}
            </div>
          );
        })
      )}

      {phoneSign && <PhoneTeacher sign={phoneSign} onClose={() => setPhoneSign(null)} />}
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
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
  const [status, setStatus] = useState("Starting camera…");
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
        setStatus("Show the sign to the camera");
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
        if (!cancelled) setError(`Camera or hand model failed to start: ${errorText(e)}`);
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
      setStatus(`Recording… ${samples.length}/${PHONE_BURST}`);
    }
    try {
      if (samples.length === 0) throw new Error("No hand seen. Hold the sign in view and try again.");
      const n = await addSamples({ signId: sign.id, samples });
      setSaved((s) => s + n);
      setStatus(`Saved ${n} examples. Record again with the hand slightly moved, or close.`);
    } catch (e) {
      setError(errorText(e));
      setStatus("Show the sign to the camera");
    } finally {
      setRecording(false);
    }
  };

  return (
    <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.85)", zIndex: 100, display: "flex", flexDirection: "column", padding: "16px", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff" }}>
        <div style={{ fontWeight: 700, fontSize: "1.1rem" }}>Teach “{sign.name}”</div>
        <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer" }}><X size={26} /></button>
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 0, borderRadius: "16px", overflow: "hidden", backgroundColor: "#000", border: `4px solid ${handVisible ? "#16A34A" : "#64748B"}` }}>
        <video ref={videoRef} playsInline muted style={{ width: "100%", height: "100%", objectFit: "contain", transform: "scaleX(-1)" }} />
      </div>
      <div style={{ color: "#fff", fontSize: "0.95rem", textAlign: "center" }}>
        {error ? <span style={{ color: "#FCA5A5" }}>{error}</span> : status}
        {saved > 0 && <div style={{ fontSize: "0.85rem", opacity: 0.8 }}>{saved} examples saved this session</div>}
      </div>
      <button
        onClick={() => void record()}
        disabled={recording || !handVisible}
        style={{ ...smallButton("#16A34A"), justifyContent: "center", padding: "16px", fontSize: "1.05rem", opacity: recording || !handVisible ? 0.5 : 1 }}
      >
        {recording ? <Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} /> : <Camera size={20} />}
        {recording ? "Hold still…" : handVisible ? "Record examples" : "No hand in view"}
      </button>
    </div>
  );
}
