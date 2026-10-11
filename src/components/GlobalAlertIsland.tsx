"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Activity, X } from "lucide-react";
import { alertRoute, isActiveAlert, useNow } from "@/utils/alertDisplay";

export default function GlobalAlertIsland() {
  const router = useRouter();
  const pathname = usePathname();
  const alerts = useQuery(api.alerts.getAlerts);
  const now = useNow(15_000);
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null);
  const spokenAlertId = useRef<string | null>(null);

  const isHandlingAlert = pathname === "/cry-detection" || pathname === "/fall-detection";

  const activeAlert = alerts && !isHandlingAlert
    ? alerts.find((a) => a._id !== dismissedAlertId && isActiveAlert(a, now))
    : undefined;

  // Speak once per new alert (a cry episode keeps the same id while it repeats)
  useEffect(() => {
    if (!activeAlert || spokenAlertId.current === activeAlert._id) return;
    spokenAlertId.current = activeAlert._id;
    if ("speechSynthesis" in window) {
      const message = activeAlert.type === "fall_detection"
        ? "Fall detected. Fall detected."
        : activeAlert.type === "reminder"
          ? activeAlert.message
          : "Cry detected. Cry detected.";
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(message));
    }
  }, [activeAlert]);

  if (!activeAlert) return null;

  return (
    <div 
      onClick={() => router.push(alertRoute(activeAlert.type))}
      style={{
        position: "fixed",
        top: "30px",
        left: "50%",
        transform: "translateX(-50%)",
        backgroundColor: "#1b1b1b",
        color: "#ffffff",
        padding: "12px 24px",
        borderRadius: "100px",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        boxShadow: activeAlert.type === "reminder" ? "0 10px 40px rgba(190, 242, 100, 0.4)" : "0 10px 40px rgba(217, 82, 74, 0.4)",
        border: activeAlert.type === "reminder" ? "2px solid #BEF264" : "2px solid #d9524a",
        cursor: "pointer",
        zIndex: 99999,
        animation: "islandSlideDown 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
      }}
    >
      <Activity size={24} color={activeAlert.type === "reminder" ? "#BEF264" : "#d9524a"} style={{ animation: "pulse 1s infinite" }} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: "160px" }}>
        <span style={{ fontWeight: 700, fontSize: "0.95rem", color: activeAlert.type === "reminder" ? "#BEF264" : "#fff" }}>
          {activeAlert.type === "fall_detection" 
            ? "Fall Detected!" 
            : activeAlert.type === "reminder"
              ? "Reminder!"
              : "Cry Detected!"}
        </span>
        <span style={{ fontWeight: 400, fontSize: "0.8rem", color: "#ccc" }}>
          {activeAlert.type === "cry_detection" && (activeAlert.count ?? 1) > 1
            ? `Heard ${activeAlert.count} times · Tap to view`
            : "Tap to view"}
        </span>
      </div>
      
      <div 
        onClick={(e) => {
          e.stopPropagation();
          setDismissedAlertId(activeAlert._id);
        }}
        style={{
          padding: "4px",
          marginLeft: "4px",
          borderRadius: "50%",
          backgroundColor: "rgba(255,255,255,0.1)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer"
        }}
      >
        <X size={16} color="#aaa" />
      </div>

      <style>{`
        @keyframes islandSlideDown {
          0% { top: -100px; opacity: 0; transform: translateX(-50%) scale(0.8); }
          100% { top: 30px; opacity: 1; transform: translateX(-50%) scale(1); }
        }
      `}</style>
    </div>
  );
}
