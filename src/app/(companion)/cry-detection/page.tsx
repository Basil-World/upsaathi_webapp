"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Phone, MapPin, Activity, ChevronLeft, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { formatAgo, formatWhen, isActiveAlert, lastSeenAt, useNow } from "@/utils/alertDisplay";
import { DEFAULT_SAFETY_PROFILE, getSafetyProfile } from "@/utils/safetyProfile";

// Emergency contact from the Teddy QR safety profile (browser storage).
// The built-in demo number is ignored so we never dial a made-up contact.
const readContactPhone = () => {
  const phone = getSafetyProfile().primaryContactPhone?.trim();
  return phone && phone !== DEFAULT_SAFETY_PROFILE.primaryContactPhone ? phone : null;
};
const noSubscription = () => () => {};

export default function CryDetectionEmergencyPage() {
  const router = useRouter();
  const now = useNow(5_000);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [resolving, setResolving] = useState(false);
  const contactPhone = useSyncExternalStore(noSubscription, readContactPhone, () => null);
  const spokenAlertId = useRef<string | null>(null);

  const alerts = useQuery(api.alerts.getAlerts);
  const cryHistory = useQuery(api.alerts.getCryHistory);
  const resolveAllOfType = useMutation(api.alerts.resolveAllOfType);

  // The alarm screen is driven by the data: an unresolved cry episode heard recently.
  const activeCry = alerts?.find((a) => a.type === "cry_detection" && isActiveAlert(a, now));

  // Announce each new cry episode once
  useEffect(() => {
    if (!activeCry || spokenAlertId.current === activeCry._id) return;
    spokenAlertId.current = activeCry._id;
    if ("speechSynthesis" in window) {
      window.speechSynthesis.speak(new SpeechSynthesisUtterance("Distress signal detected. Baby is crying."));
    }
  }, [activeCry]);

  const handleChecked = async () => {
    setResolving(true);
    try {
      await resolveAllOfType({ type: "cry_detection" });
    } finally {
      setResolving(false);
    }
  };

  const actionButton: React.CSSProperties = {
    width: "100%", backgroundColor: "#2b2b2b", borderRadius: "100px", padding: "8px",
    display: "flex", alignItems: "center", border: "none", cursor: "pointer", gap: "20px",
    textDecoration: "none",
  };
  const actionIcon = (color: string): React.CSSProperties => ({
    width: "48px", height: "48px", borderRadius: "50%", backgroundColor: color,
    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
  });

  return (
    <div style={{ minHeight: "100dvh", backgroundColor: "#1b1b1b", color: "#e5e5e5", fontFamily: "sans-serif", display: "flex", flexDirection: "column", position: "relative" }}>

      {/* Back Button Overlay */}
      <button
        onClick={() => router.back()}
        aria-label="Back"
        style={{ position: "absolute", top: "24px", left: "24px", background: "none", border: "none", color: "#888", cursor: "pointer", zIndex: 10 }}
      >
        <ChevronLeft size={28} />
      </button>

      {activeCry ? (
        <div style={{ flex: 1, padding: "80px 24px 40px 24px", display: "flex", flexDirection: "column" }}>

          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingBottom: "20px" }}>
            <div style={{
              width: "180px", height: "180px",
              borderRadius: "50%",
              backgroundColor: "rgba(217, 82, 74, 0.15)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 0 40px rgba(217, 82, 74, 0.4)",
              marginBottom: "30px",
              position: "relative"
            }}>
              <Activity size={80} color="#d9524a" style={{ animation: "pulse 1s infinite" }} />
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: "50%", border: "4px solid rgba(217, 82, 74, 0.5)", animation: "radarPulse 1.5s infinite" }}></div>
            </div>

            <h1 style={{ margin: "0 0 8px 0", fontSize: "1.8rem", fontWeight: 700, color: "#f8f8f8", textAlign: "center" }}>
              Cry Detected!
            </h1>
            <p style={{ margin: "0 0 16px 0", fontSize: "0.95rem", color: "#9ca3af", textAlign: "center" }}>
              Please check on your baby immediately.
            </p>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "#9ca3af", textAlign: "center", lineHeight: 1.6 }}>
              First heard at {formatWhen(activeCry.timestamp, now)} · last heard {formatAgo(lastSeenAt(activeCry), now)}
              <br />
              {(activeCry.count ?? 1) > 1 ? `Detected ${activeCry.count} times` : "Detected once"}
              {activeCry.confidence !== undefined && ` · ${Math.round(activeCry.confidence * 100)}% confidence`}
            </p>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <button onClick={handleChecked} disabled={resolving} style={{ ...actionButton, opacity: resolving ? 0.6 : 1 }}>
              <div style={actionIcon("#4c8b55")}>
                <CheckCircle2 size={24} color="#111" />
              </div>
              <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>
                {resolving ? "Clearing…" : "I've checked on the baby"}
              </span>
            </button>

            <button onClick={() => router.push("/gps-fencing")} style={actionButton}>
              <div style={actionIcon("#d8b036")}>
                <MapPin size={24} color="#111" />
              </div>
              <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Map Location</span>
            </button>

            {contactPhone ? (
              <a href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`} style={actionButton}>
                <div style={actionIcon("#d9524a")}>
                  <Phone size={24} color="#111" fill="#111" />
                </div>
                <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Call {contactPhone}</span>
              </a>
            ) : (
              <button onClick={() => router.push("/teddy-qr")} style={actionButton}>
                <div style={actionIcon("#d9524a")}>
                  <Phone size={24} color="#111" fill="#111" />
                </div>
                <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Add an emergency contact</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center" }}>

          <div style={{ width: "120px", height: "120px", borderRadius: "50%", backgroundColor: "#222", border: "1px solid #333", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "24px", position: "relative" }}>
            <Activity size={48} color="#555" />
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: "50%", border: "2px solid #333", animation: "radarPulse 2s infinite" }}></div>
          </div>

          <h2 style={{ margin: "0 0 8px 0", fontSize: "1.2rem", fontWeight: 500, color: "#888" }}>Monitoring Teddy</h2>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#555" }}>This screen alerts you as soon as the teddy hears crying.</p>

          {/* History List */}
          <div style={{ marginTop: "40px", width: "100%", maxWidth: "400px", textAlign: "left" }}>
            <h3 style={{ fontSize: "1rem", color: "#888", marginBottom: "16px", borderBottom: "1px solid #333", paddingBottom: "8px" }}>Recent Detections</h3>

            {cryHistory === undefined ? (
              <p style={{ color: "#555", fontSize: "0.85rem", textAlign: "center" }}>Loading history...</p>
            ) : cryHistory.length === 0 ? (
              <p style={{ color: "#555", fontSize: "0.85rem", textAlign: "center" }}>No cries detected recently.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "12px" }}>
                  {(showAllHistory ? cryHistory : cryHistory.slice(0, 5)).map((alert) => (
                    <li key={alert._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#2b2b2b", padding: "12px 16px", borderRadius: "8px", gap: "12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                        <Activity size={18} color={alert.resolved ? "#666" : "#d9524a"} style={{ flexShrink: 0 }} />
                        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                          <span style={{ color: "#e5e5e5", fontSize: "0.9rem" }}>
                            {(alert.count ?? 1) > 1 ? `Crying · heard ${alert.count} times` : "Crying"}
                          </span>
                          <span style={{ color: "#777", fontSize: "0.75rem" }}>
                            {alert.resolved ? "Checked" : "Not checked yet"}
                            {alert.confidence !== undefined && ` · ${Math.round(alert.confidence * 100)}%`}
                          </span>
                        </div>
                      </div>
                      <span style={{ color: "#888", fontSize: "0.75rem", whiteSpace: "nowrap" }}>
                        {formatWhen(alert.timestamp, now)}
                      </span>
                    </li>
                  ))}
                </ul>

                {cryHistory.length > 5 && (
                  <button
                    onClick={() => setShowAllHistory(!showAllHistory)}
                    style={{
                      marginTop: "8px", padding: "10px",
                      backgroundColor: "transparent", border: "1px solid #444",
                      borderRadius: "8px", color: "#aaa", cursor: "pointer",
                      fontSize: "0.85rem", width: "100%"
                    }}
                  >
                    {showAllHistory ? "Show Less" : `View All (${cryHistory.length})`}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes radarPulse {
          0% { transform: scale(1); opacity: 1; }
          100% { transform: scale(1.5); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
