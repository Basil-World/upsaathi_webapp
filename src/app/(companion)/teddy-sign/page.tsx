"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, Camera, CheckCircle2, ListChecks, Loader2, Volume2, XCircle } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { formatAgo, formatWhen, useNow } from "@/utils/alertDisplay";

const STEPS: Record<string, string> = {
  triggering: "Waiting for the camera…",
  waiting_photos: "Camera is taking photos…",
  collecting: "Receiving photos…",
  recognizing: "Reading the sign…",
};

export default function TeddySignPage() {
  const now = useNow(1_000);
  const allCaptures = useQuery(api.signCamera.recentCaptures);
  const captures = allCaptures?.filter((c) => !c.teachSignId); // teaching recordings live on the signs page
  const requestCapture = useMutation(api.signCamera.requestCapture);
  const [requesting, setRequesting] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const latest = captures?.[0];
  const busy = requesting || (latest !== undefined && latest.status in STEPS && now - latest.createdAt < 60_000);

  const readSign = async () => {
    setRequesting(true);
    setRequestError(null);
    try {
      await requestCapture({});
    } catch (e) {
      setRequestError(e instanceof Error ? e.message : String(e));
    } finally {
      setRequesting(false);
    }
  };

  const card: React.CSSProperties = {
    backgroundColor: "var(--card-bg, #fff)", borderRadius: "20px", padding: "20px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
  };

  return (
    <div style={{ padding: "20px", paddingBottom: "120px", minHeight: "100vh", backgroundColor: "var(--bg-main)", display: "flex", flexDirection: "column", gap: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        <Link href="/sign" aria-label="Back" style={{ color: "var(--text-main)", display: "flex" }}>
          <ArrowLeft size={24} />
        </Link>
        <h1 style={{ margin: 0, fontSize: "1.5rem", color: "var(--text-main)", flex: 1 }}>Teddy Sign Reader</h1>
        <Link href="/teddy-sign/signs" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#4F46E5", fontWeight: 600, fontSize: "0.9rem", textDecoration: "none" }}>
          <ListChecks size={18} /> Signs
        </Link>
      </div>

      <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem", lineHeight: 1.5 }}>
        Show a sign to the teddy, then tap the button. The teddy&apos;s camera takes 5 photos, the sign is
        recognised in the cloud, and the teddy says it out loud.
      </p>

      <button
        onClick={readSign}
        disabled={busy}
        style={{
          display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
          padding: "16px", borderRadius: "16px", border: "none", fontSize: "1.05rem", fontWeight: 600,
          backgroundColor: busy ? "#C7D2FE" : "#4F46E5", color: "#fff", cursor: busy ? "default" : "pointer",
        }}
      >
        {busy ? <Loader2 size={22} style={{ animation: "spin 1s linear infinite" }} /> : <Camera size={22} />}
        {busy ? "Reading…" : "Read sign with teddy camera"}
      </button>
      {requestError && <p style={{ margin: 0, color: "#DC2626", fontSize: "0.85rem" }}>{requestError}</p>}

      {captures === undefined ? (
        <p style={{ color: "var(--text-secondary)" }}>Loading…</p>
      ) : latest === undefined ? (
        <div style={{ ...card, textAlign: "center", color: "var(--text-secondary)" }}>No readings yet.</div>
      ) : (
        <div style={card}>
          {latest.status in STEPS ? (
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "var(--text-main)" }}>
              <Loader2 size={22} style={{ animation: "spin 1s linear infinite" }} />
              <div>
                <div style={{ fontWeight: 600 }}>{STEPS[latest.status]}</div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                  {latest.frames.length}/{latest.requestedFrames} photos · {Math.round((now - latest.createdAt) / 1000)}s
                </div>
              </div>
            </div>
          ) : latest.status === "failed" ? (
            <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
              <XCircle size={24} color="#DC2626" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, color: "var(--text-main)" }}>Couldn&apos;t read the sign</div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{latest.error}</div>
              </div>
            </div>
          ) : latest.sign ? (
            <div style={{ textAlign: "center" }}>
              <CheckCircle2 size={28} color="#16A34A" />
              <div style={{ fontSize: "2.2rem", fontWeight: 700, color: "var(--text-main)", margin: "6px 0" }}>{latest.sign}</div>
              <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                {Math.round((latest.confidence ?? 0) * 100)}% confident · {latest.votes}/{latest.frames.length} photos agree
              </div>
              {latest.speechCommandId && (
                <div style={{ marginTop: "8px", fontSize: "0.85rem", color: "#4F46E5", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <Volume2 size={16} /> Teddy says “{latest.spoken ?? latest.sign}”
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
              <XCircle size={24} color="#F59E0B" style={{ flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600, color: "var(--text-main)" }}>No sign recognised</div>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {latest.reason ?? "Try again with the hand clearly in view"}
                </div>
                <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "4px" }}>
                  Tip: whole hand and wrist in the middle of the picture, light in front of the hand.
                </div>
              </div>
            </div>
          )}

          {latest.frameUrls.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "6px", marginTop: "16px" }}>
              {latest.frameUrls.map((url, i) =>
                url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={url} alt={`Photo ${i + 1}`} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: "8px", backgroundColor: "#eee" }} />
                ) : null,
              )}
            </div>
          )}
        </div>
      )}

      {captures && captures.length > 1 && (
        <div style={card}>
          <h2 style={{ margin: "0 0 12px 0", fontSize: "1rem", color: "var(--text-main)" }}>Earlier readings</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "10px" }}>
            {captures.slice(1).map((c) => (
              <li key={c._id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.9rem", color: "var(--text-main)" }}>
                <span>{c.sign ?? (c.status === "failed" ? "Failed" : c.status === "done" ? "Not recognised" : "In progress")}</span>
                <span style={{ color: "var(--text-secondary)" }}>
                  {now - c.createdAt < 3_600_000 ? formatAgo(c.createdAt, now) : formatWhen(c.createdAt, now)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
