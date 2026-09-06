"use client";

import React, { useState, useEffect } from "react";
import { Phone, MapPin, Camera, Activity, ShieldAlert, ChevronLeft, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../convex/_generated/api";

export default function CryDetectionEmergencyPage() {
  const router = useRouter();
  
  const [isAlerting, setIsAlerting] = useState<boolean>(false);
  const [countdown, setCountdown] = useState(60);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Convex Connection Logic
  const alerts = useQuery(api.alerts.getAlerts);
  const cryHistory = useQuery(api.alerts.getCryHistory);
  const resolveAlert = useMutation(api.alerts.resolveAlert);

  useEffect(() => {
    // If there is an active (unresolved) cry_detection alert from the last 5 minutes
    const activeCryAlert = alerts?.find(
      a => a.type === "cry_detection" && !a.resolved && (Date.now() - a.timestamp < 5 * 60 * 1000)
    );
    
    if (activeCryAlert && !isAlerting) {
      triggerAlert();
    }
  }, [alerts, isAlerting]);

  // Alert & Countdown Logic
  const triggerAlert = () => {
    setIsAlerting(true);
    setCountdown(60);
    
    if ("speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance("Distress signal detected. Baby is crying.");
      window.speechSynthesis.speak(utterance);
    }
  };

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isAlerting && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isAlerting, countdown]);

  const handleClearAlert = async () => {
    setIsAlerting(false);
    setCountdown(60);
    
    // Resolve all active cry alerts in Convex
    const activeCryAlerts = alerts?.filter(a => a.type === "cry_detection" && !a.resolved) || [];
    for (const alert of activeCryAlerts) {
      await resolveAlert({ id: alert._id });
    }
  };

  return (
    <div style={{ minHeight: "100dvh", backgroundColor: "#1b1b1b", color: "#e5e5e5", fontFamily: "sans-serif", display: "flex", flexDirection: "column", position: "relative" }}>
      
      {/* Back Button Overlay */}
      <button 
        onClick={() => router.back()} 
        style={{ position: "absolute", top: "24px", left: "24px", background: "none", border: "none", color: "#888", cursor: "pointer", zIndex: 10 }}
      >
        <ChevronLeft size={28} />
      </button>

      {isAlerting ? (
        <div style={{ flex: 1, padding: "80px 24px 40px 24px", display: "flex", flexDirection: "column" }}>
          
          {/* Header Text */}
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
            <p style={{ margin: 0, fontSize: "0.95rem", color: "#9ca3af", textAlign: "center" }}>
              Please check on your baby immediately.
            </p>
          </div>

          {/* Bottom Actions */}
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            
            <button 
              onClick={handleClearAlert} // Using clear alert for the green button to reset state (like "I'm OK")
              style={{ 
                width: "100%", backgroundColor: "#2b2b2b", borderRadius: "100px", padding: "8px",
                display: "flex", alignItems: "center", border: "none", cursor: "pointer", gap: "20px"
              }}
            >
              <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "#4c8b55", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <MapPin size={24} color="#111" />
              </div>
              <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Map Location</span>
            </button>

            <button style={{ 
                width: "100%", backgroundColor: "#2b2b2b", borderRadius: "100px", padding: "8px",
                display: "flex", alignItems: "center", border: "none", cursor: "pointer", gap: "20px"
              }}
            >
              <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "#d8b036", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Camera size={24} color="#111" />
              </div>
              <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Camera</span>
            </button>

            <button style={{ 
                width: "100%", backgroundColor: "#2b2b2b", borderRadius: "100px", padding: "8px",
                display: "flex", alignItems: "center", border: "none", cursor: "pointer", gap: "20px"
              }}
            >
              <div style={{ width: "48px", height: "48px", borderRadius: "50%", backgroundColor: "#d9524a", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Phone size={24} color="#111" fill="#111" />
              </div>
              <span style={{ fontSize: "1rem", color: "#d1d5db", fontWeight: 500 }}>Emergency Call</span>
            </button>

          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center" }}>
          
          <div style={{ width: "120px", height: "120px", borderRadius: "50%", backgroundColor: "#222", border: "1px solid #333", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "24px", position: "relative" }}>
             <Activity size={48} color="#555" />
             {/* Pulse effect */}
             <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: "50%", border: "2px solid #333", animation: "radarPulse 2s infinite" }}></div>
          </div>
          
          <h2 style={{ margin: "0 0 8px 0", fontSize: "1.2rem", fontWeight: 500, color: "#888" }}>Monitoring Teddy</h2>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#555" }}>Listening to Convex Database for Alerts...</p>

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
                    <li key={alert._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "#2b2b2b", padding: "12px 16px", borderRadius: "8px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <Activity size={18} color="#d9524a" />
                        <span style={{ color: "#e5e5e5", fontSize: "0.9rem" }}>{alert.message || "Cry detected"}</span>
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                        <span style={{ color: "#888", fontSize: "0.75rem" }}>
                          {new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span style={{ color: "#666", fontSize: "0.7rem", marginTop: "2px", display: "flex", alignItems: "center", gap: "2px" }}>
                          <MapPin size={10} /> Nursery Room
                        </span>
                      </div>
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
        @keyframes bounce {
          0%, 100% { transform: scaleY(1); }
          50% { transform: scaleY(1.8); }
        }
        @keyframes radarPulse {
          0% { transform: scale(1); opacity: 1; }
          100% { transform: scale(1.5); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
