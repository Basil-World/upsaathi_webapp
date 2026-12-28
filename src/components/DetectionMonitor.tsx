"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReference } from "convex/server";
import { CheckCircle2, ChevronLeft, Phone, UserPlus } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { formatAgo, formatWhen, isActiveAlert, lastSeenAt, useNow } from "@/utils/alertDisplay";
import { announceOnce } from "@/utils/alertMemory";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { telHref } from "@/utils/emergencyContact";
import { teddyStatus } from "@/utils/teddyStatus";
import { NotificationsHint } from "@/components/PhoneNotifications";
import { Contained, EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";

type HistoryQuery = FunctionReference<"query", "public", Record<string, never>, Doc<"alerts">[]>;

/**
 * Cry and fall monitoring screen. While an alert from the teddy is active it shows a
 * full-screen alarm with "I've checked" and "Call <contact>"; otherwise the history.
 */
export function DetectionMonitor(props: {
  type: "cry_detection" | "fall_detection";
  title: string;
  idleText: string;
  alarmTitle: string;
  alarmText: string;
  spokenAlarm: string;
  checkedLabel: string;
  eventLabel: string; // history row label, e.g. "Crying"
  icon: React.ComponentType<{ size?: number; color?: string; style?: React.CSSProperties }>;
  historyQuery: HistoryQuery;
}) {
  const { type, icon: Icon } = props;
  const now = useNow(5_000);
  const savedContact = useEmergencyContact();
  const [showAll, setShowAll] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [failed, setFailed] = useState(false);

  const alerts = useQuery(api.alerts.getAlerts);
  const history = useQuery(props.historyQuery, {});
  const teddy = teddyStatus(useQuery(api.health.getSystemStatus)?.devices, now);
  const resolveAllOfType = useMutation(api.alerts.resolveAllOfType);

  const active = alerts?.find((a) => a.type === type && isActiveAlert(a, now));

  // Announce each new episode once
  useEffect(() => {
    if (active) announceOnce(active._id, props.spokenAlarm);
  }, [active, props.spokenAlarm]);

  const handleChecked = async () => {
    setResolving(true);
    setFailed(false);
    try {
      await resolveAllOfType({ type });
    } catch {
      setFailed(true);
    } finally {
      setResolving(false);
    }
  };

  const saveError = failed && (
    <p role="alert" style={{ margin: 0, color: active ? "#FCA5A5" : colors.danger, fontSize: "0.9rem" }}>That didn&apos;t save. Check your connection and try again.</p>
  );
  const contact = savedContact.phone ? savedContact : null;
  const contactLabel = contact ? `Call ${contact.name || contact.phone}` : "Add an emergency contact";

  if (active) {
    return (
      <div style={{ minHeight: "100dvh", backgroundColor: "#1b1b1b", color: "#e5e5e5", display: "flex", flexDirection: "column", padding: "20px 24px 110px" }}>
        <Link href="/" aria-label="Back" style={{ color: "#888", display: "flex", width: "40px" }}><ChevronLeft size={28} /></Link>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "20px 0" }}>
          <div style={{ width: "170px", height: "170px", borderRadius: "50%", backgroundColor: "rgba(217,82,74,0.15)", boxShadow: "0 0 40px rgba(217,82,74,0.4)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "28px", position: "relative" }}>
            <Icon size={76} color="#d9524a" style={{ animation: "pulse 1s infinite" }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "4px solid rgba(217,82,74,0.5)", animation: "radarPulse 1.5s infinite" }} />
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.8rem", color: "#f8f8f8" }}>{props.alarmTitle}</h1>
          <p style={{ margin: "0 0 14px", color: "#9ca3af" }}>{props.alarmText}</p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#9ca3af", lineHeight: 1.6 }}>
            First at {formatWhen(active.timestamp, now)} · last {formatAgo(lastSeenAt(active), now)}
            <br />
            {(active.count ?? 1) > 1 ? `Detected ${active.count} times` : "Detected once"}
            {active.confidence !== undefined && ` · ${Math.round(active.confidence * 100)}% confidence`}
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {saveError}
          <button onClick={handleChecked} disabled={resolving} style={{ ...buttonStyle("success", { full: true }), padding: "18px", opacity: resolving ? 0.6 : 1 }}>
            <CheckCircle2 size={22} /> {resolving ? "Clearing…" : props.checkedLabel}
          </button>
          <Link href={contact ? telHref(contact.phone) : "/profile#contact"} style={{ ...buttonStyle("danger", { full: true }), padding: "18px" }}>
            {contact ? <Phone size={22} /> : <UserPlus size={22} />} {contactLabel}
          </Link>
        </div>
        <style>{`@keyframes radarPulse { 0% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }`}</style>
      </div>
    );
  }

  const rows = history ? (showAll ? history : history.slice(0, 5)) : [];
  const unchecked = alerts?.filter((a) => a.type === type).length ?? 0;
  const off = teddy.status === "offline" || teddy.status === "never";
  const statusTitle = off ? "Not monitoring" : teddy.status === "checking" ? "Checking the teddy…" : "Monitoring the teddy";
  const statusText =
    teddy.status === "never"
      ? "The teddy has never connected. Turn it on and check its Wi-Fi."
      : teddy.status === "offline"
        ? `The teddy is offline (last seen ${formatAgo(teddy.lastSeen ?? now, now)}). You won't get alerts until it reconnects.`
        : teddy.status === "checking"
          ? "Looking for the teddy's connection."
          : props.idleText;
  return (
    <Screen>
      <PageHeader title={props.title} backHref="/" />

      <div role="status" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "14px", ...(off ? { backgroundColor: colors.dangerSoft } : {}) }}>
        <div style={{ width: "52px", height: "52px", borderRadius: "50%", backgroundColor: off ? "#FEE2E2" : colors.successSoft, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon size={26} color={off ? colors.danger : teddy.status === "checking" ? colors.muted : colors.success} />
        </div>
        <div>
          <div style={{ fontWeight: 700, color: off ? colors.danger : "var(--text-main)" }}>{statusTitle}</div>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{statusText}</div>
        </div>
      </div>

      {/* An alarm ends after 10 minutes; anything nobody checked can still be cleared here */}
      {unchecked > 0 && (
        <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{unchecked} not checked yet</div>
          {saveError}
          <button onClick={handleChecked} disabled={resolving} style={{ ...buttonStyle("success", { full: true }), opacity: resolving ? 0.6 : 1 }}>
            <CheckCircle2 size={20} /> {resolving ? "Saving…" : props.checkedLabel}
          </button>
        </div>
      )}

      <Contained fallback={null}><NotificationsHint /></Contained>
      {!contact && (
        <Link href="/profile#contact" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", backgroundColor: colors.warningSoft, color: "#92400E", fontSize: "0.9rem" }}>
          <UserPlus size={20} /> Add an emergency contact so you can call them from an alert.
        </Link>
      )}

      <h2 style={{ margin: "8px 0 0", fontSize: "1.05rem", color: "var(--text-main)" }}>Recent detections</h2>
      {history === undefined ? (
        <EmptyState>Loading…</EmptyState>
      ) : history.length === 0 ? (
        <EmptyState>Nothing detected yet.</EmptyState>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {rows.map((a) => (
            <div key={a._id} style={{ ...cardStyle, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                <Icon size={18} color={a.resolved ? colors.muted : colors.danger} style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--text-main)" }}>
                    {props.eventLabel}{(a.count ?? 1) > 1 ? ` · ${a.count} times` : ""}
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                    {a.resolved ? "Checked" : "Not checked yet"}
                    {a.confidence !== undefined && ` · ${Math.round(a.confidence * 100)}%`}
                  </div>
                </div>
              </div>
              <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>{formatWhen(a.timestamp, now)}</span>
            </div>
          ))}
          {history.length > 5 && (
            <button onClick={() => setShowAll(!showAll)} style={buttonStyle("secondary", { full: true, small: true })}>
              {showAll ? "Show less" : `Show all (${history.length})`}
            </button>
          )}
        </div>
      )}
    </Screen>
  );
}
