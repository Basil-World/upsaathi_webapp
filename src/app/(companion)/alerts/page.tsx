"use client";

import React, { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { Bell, Activity, ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AlertsPage() {
  const router = useRouter();
  const [isExpanded, setIsExpanded] = useState(false);
  const alerts = useQuery(api.alerts.getAlerts);

  const displayedAlerts = alerts ? (isExpanded ? alerts : alerts.slice(0, 5)) : undefined;

  return (
    <div style={{ padding: "20px", paddingBottom: "100px", minHeight: "100vh", backgroundColor: "var(--bg-main)" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "30px" }}>
        <button
          onClick={() => router.back()}
          style={{
            background: "none",
            border: "none",
            color: "var(--text-main)",
            cursor: "pointer",
            display: "flex",
            alignItems: "center"
          }}
        >
          <ArrowLeft size={24} />
        </button>
        <h1 style={{ margin: 0, fontSize: "1.5rem", color: "var(--text-main)" }}>Notifications</h1>
      </div>

      {/* Alerts List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {!alerts ? (
          <p style={{ color: "var(--text-secondary)", textAlign: "center" }}>Loading notifications...</p>
        ) : alerts.length === 0 ? (
          <div style={{ textAlign: "center", padding: "40px 20px", color: "var(--text-secondary)", backgroundColor: "var(--card-bg)", borderRadius: "20px" }}>
            <Bell size={48} style={{ opacity: 0.2, marginBottom: "16px" }} />
            <p style={{ margin: 0 }}>No new alerts</p>
          </div>
        ) : (
          <>
            {displayedAlerts.map((alert) => (
              <div
                key={alert._id}
                onClick={() => {
                  if (alert.type === "fall_detection") router.push("/fall-detection");
                  else router.push("/cry-detection");
                }}
                style={{
                  backgroundColor: "var(--card-bg)",
                  borderRadius: "20px",
                  padding: "16px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
                  borderLeft: `4px solid ${alert.type === "fall_detection" ? "#F59E0B" : "#EF4444"}`,
                  cursor: "pointer"
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                  <div style={{ 
                    backgroundColor: alert.type === "fall_detection" ? "rgba(245, 158, 11, 0.1)" : "rgba(239, 68, 68, 0.1)", 
                    padding: "10px", 
                    borderRadius: "50%" 
                  }}>
                    <Activity size={20} color={alert.type === "fall_detection" ? "#F59E0B" : "#EF4444"} />
                  </div>
                  <div>
                    <h3 style={{ margin: "0 0 4px 0", fontSize: "1rem", color: "var(--text-main)" }}>
                      {alert.type === "fall_detection" ? "Fall Detected" : "Cry Detected"}
                    </h3>
                    <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {alert.message}
                    </p>
                  </div>
                </div>
                <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  {new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
            
            {alerts.length > 5 && (
              <button 
                onClick={() => setIsExpanded(!isExpanded)}
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--text-secondary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  padding: "12px",
                  cursor: "pointer",
                  fontSize: "0.9rem",
                  fontWeight: 600,
                  marginTop: "8px"
                }}
              >
                {isExpanded ? "Show less" : `Show ${alerts.length - 5} more`}
                {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
