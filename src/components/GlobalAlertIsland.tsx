"use client";

import React, { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Activity, X } from "lucide-react";

export default function GlobalAlertIsland() {
  const router = useRouter();
  const pathname = usePathname();
  const alerts = useQuery(api.alerts.getAlerts);
  const [showIsland, setShowIsland] = useState(false);
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null);

  const isHandlingAlert = pathname === "/cry-detection" || pathname === "/fall-detection";
  
  const activeAlert = alerts && !isHandlingAlert 
    ? alerts.find(a => !a.resolved && a._id !== dismissedAlertId && Date.now() - a.timestamp < 5 * 60 * 1000)
    : undefined;

  useEffect(() => {
    if (activeAlert) {
      setShowIsland(true);

      // Voice alert logic
      if (!showIsland) { // If it just appeared
        if ("speechSynthesis" in window) {
          const message = activeAlert.type === "fall_detection" 
            ? "Fall detected. Fall detected." 
            : activeAlert.type === "reminder"
              ? activeAlert.message
              : "Cry detected. Cry detected.";
          const utterance = new SpeechSynthesisUtterance(message);
          window.speechSynthesis.speak(utterance);
        }
      }
    } else {
      setShowIsland(false);
    }
  }, [activeAlert, showIsland]);

  if (!showIsland) return null;

  return (
    <div 
      onClick={() => {
        // If there's an active alert, route to the correct page based on its type
        if (activeAlert?.type === "fall_detection") {
          router.push("/fall-detection");
        } else if (activeAlert?.type === "reminder") {
          router.push("/reminders");
        } else {
          router.push("/cry-detection");
        }
      }}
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
        boxShadow: activeAlert?.type === "reminder" ? "0 10px 40px rgba(190, 242, 100, 0.4)" : "0 10px 40px rgba(217, 82, 74, 0.4)",
        border: activeAlert?.type === "reminder" ? "2px solid #BEF264" : "2px solid #d9524a",
        cursor: "pointer",
        zIndex: 99999,
        animation: "islandSlideDown 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)",
      }}
    >
      <Activity size={24} color={activeAlert?.type === "reminder" ? "#BEF264" : "#d9524a"} style={{ animation: "pulse 1s infinite" }} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: "160px" }}>
        <span style={{ fontWeight: 700, fontSize: "0.95rem", color: activeAlert?.type === "reminder" ? "#BEF264" : "#fff" }}>
          {activeAlert?.type === "fall_detection" 
            ? "Fall Detected!" 
            : activeAlert?.type === "reminder"
              ? "Reminder!"
              : "Cry Detected!"}
        </span>
        <span style={{ fontWeight: 400, fontSize: "0.8rem", color: "#ccc" }}>
          Tap to view
        </span>
      </div>
      
      <div 
        onClick={(e) => {
          e.stopPropagation();
          if (activeAlert) setDismissedAlertId(activeAlert._id);
          setShowIsland(false);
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
