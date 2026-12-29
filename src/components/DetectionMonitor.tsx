"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { outcomeOf } from "../../convex/alertRules";
import type { FunctionReference } from "convex/server";
import { CheckCircle2, ChevronLeft, Phone, UserPlus } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { clearsText, formatAgo, formatWhen, isActiveAlert, lastSeenAt, useNow, waitingCount } from "@/utils/alertDisplay";
import { announceOnce } from "@/utils/alertMemory";
import { useDemo } from "@/demo/demoMode";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { telHref } from "@/utils/emergencyContact";
import { teddyStatus } from "@/utils/teddyStatus";
import { OutcomeSheet } from "@/components/OutcomeSheet";
import { NotificationsHint } from "@/components/PhoneNotifications";
import { Contained, EmptyState, PageHeader, Screen, buttonStyle, cardStyle, listCardStyle, colors } from "@/components/ui";
import { t, translate, type Key } from "@/i18n";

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
  spokenAlarm: Key;
  checkedLabel: string;
  eventLabel: string; // history row label, e.g. "Crying"
  icon: React.ComponentType<{ size?: number; color?: string; style?: React.CSSProperties }>;
  historyQuery: HistoryQuery;
}) {
  const { type, icon: Icon } = props;
  const now = useNow(5_000);
  const demo = useDemo();
  const savedContact = useEmergencyContact();
  const [showAll, setShowAll] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState<Doc<"alerts"> | null>(null); // "What happened?"
  const [confirming, setConfirming] = useState(false);
  const closeSheet = useCallback(() => setAsking(null), []);

  const alerts = useQuery(api.alerts.getAlerts);
  const history = useQuery(props.historyQuery, {});
  const teddy = teddyStatus(useQuery(api.health.getSystemStatus)?.devices, now);
  const resolveAllOfType = useMutation(api.alerts.resolveAllOfType);

  const unchecked = waitingCount(alerts, type);
  const active = alerts?.find((a) => a.type === type && isActiveAlert(a, now));

  // Announce each new episode once
  useEffect(() => {
    if (active) announceOnce(active._id, t(props.spokenAlarm), props.spokenAlarm);
  }, [active, props.spokenAlarm]);

  const handleChecked = async () => {
    setResolving(true);
    setFailed(false);
    try {
      await resolveAllOfType({ type });
      setConfirming(false);
      if (active) setAsking(active); // only after it is saved: answering is optional
    } catch {
      setFailed(true);
    } finally {
      setResolving(false);
    }
  };

  const saveError = failed && (
    <p role="alert" style={{ margin: 0, color: active ? "#FCA5A5" : colors.danger, fontSize: "0.9rem" }}>{t("That didn't save. Check your connection and try again.")}</p>
  );
  const contact = savedContact.phone ? savedContact : null;
  const contactLabel = contact ? t("Call {name}", { name: contact.name || contact.phone }) : t("Add an emergency contact");

  if (active) {
    return (
      <div style={{ minHeight: "100dvh", backgroundColor: "#1b1b1b", color: "#e5e5e5", display: "flex", flexDirection: "column", padding: "20px 24px 110px" }}>
        <Link href="/" aria-label={t("Back")} style={{ color: "#888", display: "flex", width: "40px" }}><ChevronLeft size={28} /></Link>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "20px 0" }}>
          <div style={{ width: "170px", height: "170px", borderRadius: "50%", backgroundColor: "rgba(217,82,74,0.15)", boxShadow: "0 0 40px rgba(217,82,74,0.4)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "28px", position: "relative" }}>
            <Icon size={76} color="#d9524a" style={{ animation: "pulse 1s infinite" }} />
            <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "4px solid rgba(217,82,74,0.5)", animation: "radarPulse 1.5s infinite" }} />
          </div>
          <h1 style={{ margin: "0 0 8px", fontSize: "1.8rem", color: "#f8f8f8" }}>{props.alarmTitle}</h1>
          <p style={{ margin: "0 0 14px", color: "#9ca3af" }}>{props.alarmText}</p>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "#9ca3af", lineHeight: 1.6 }}>
            {t("First at {when} · latest {ago}", { when: formatWhen(active.timestamp, now), ago: formatAgo(lastSeenAt(active), now) })}
            <br />
            {(active.count ?? 1) > 1 ? t("Detected {count} times", { count: active.count ?? 1 }) : t("Detected once")}
            {active.confidence !== undefined && t(" · {n}% confidence", { n: Math.round(active.confidence * 100) })}
          </p>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {saveError}
          {unchecked > 1 && <p style={{ margin: 0, textAlign: "center", fontSize: "0.9rem", color: "#d1d5db" }}>{clearsText(unchecked, type)}</p>}
          <button onClick={handleChecked} disabled={resolving} style={{ ...buttonStyle("success", { full: true }), padding: "18px", opacity: resolving ? 0.6 : 1 }}>
            <CheckCircle2 size={22} /> {resolving ? t("Clearing…") : unchecked > 1 ? t("{checkedLabel} (all {unchecked})", { checkedLabel: props.checkedLabel, unchecked }) : props.checkedLabel}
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
  const off = teddy.status === "offline" || teddy.status === "never";
  const statusTitle = t(off ? "Not monitoring" : teddy.status === "checking" ? "Checking the teddy…" : "Monitoring the teddy");
  const statusText =
    teddy.status === "never"
      ? t("The teddy has never connected. Turn it on and check its Wi-Fi.")
      : teddy.status === "offline"
        ? t("The teddy is offline (last seen {ago}). You won't get alerts until it reconnects.", { ago: formatAgo(teddy.lastSeen ?? now, now) })
        : teddy.status === "checking"
          ? t("Looking for the teddy's connection.")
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
          <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{t("{unchecked} not checked yet", { unchecked })}</div>
          {saveError}
          {confirming ? (
            <>
              <p role="status" style={{ margin: 0, fontSize: "0.9rem" }}>{unchecked === 1 ? t("Mark it as checked? You can still say what happened below.") : t("Mark all {unchecked} as checked? You can still say what happened below.", { unchecked })}</p>
              <div style={{ display: "flex", gap: "10px" }}>
                <button onClick={() => setConfirming(false)} disabled={resolving} style={{ ...buttonStyle("secondary"), flex: 1 }}>{t("Not yet")}</button>
                <button onClick={handleChecked} disabled={resolving} style={{ ...buttonStyle("success"), flex: 1 }}>{resolving ? t("Saving…") : t("Yes, checked")}</button>
              </div>
            </>
          ) : (
            <button onClick={() => setConfirming(true)} style={buttonStyle("success", { full: true })}>
              <CheckCircle2 size={20} /> {unchecked > 1 ? t("{checkedLabel} (all {unchecked})", { checkedLabel: props.checkedLabel, unchecked }) : props.checkedLabel}
            </button>
          )}
        </div>
      )}

      <Contained fallback={null}><NotificationsHint /></Contained>
      {!contact && !demo && (
        <Link href="/profile#contact" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", backgroundColor: colors.warningSoft, color: "#92400E", fontSize: "0.9rem" }}>
          <UserPlus size={20} style={{ flexShrink: 0 }} />{" "}{t("Add an emergency contact so you can call them from an alert.")}
        </Link>
      )}

      <h2 style={{ margin: "8px 0 0", fontSize: "1.05rem", color: "var(--text-main)" }}>{t("Recent detections")}</h2>
      {history === undefined ? (
        <EmptyState>{t("Loading…")}</EmptyState>
      ) : history.length === 0 ? (
        <EmptyState>{t("Nothing detected yet.")}</EmptyState>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {rows.map((a) => (
            <button key={a._id} onClick={() => setAsking(a)} style={{ ...listCardStyle, padding: "12px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", border: "none", font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                <Icon size={18} color={a.resolved ? colors.muted : colors.danger} style={{ flexShrink: 0 }} />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--text-main)" }}>
                    {props.eventLabel}{(a.count ?? 1) > 1 ? t(" · {count} times", { count: a.count ?? 1 }) : ""}
                  </div>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    {translate(outcomeOf(a.type, a.outcome)?.label ?? (a.resolved ? "Checked" : "Not checked yet"))}
                    {a.confidence !== undefined && t(" · {n}% sure", { n: Math.round(a.confidence * 100) })}
                  </div>
                  {a.note && <div style={{ fontSize: "0.82rem", overflowWrap: "anywhere" }}>{a.note}</div>}
                  {!a.outcome && <div style={{ fontSize: "0.82rem", fontWeight: 600, color: colors.primary }}>{t("Say what happened")}</div>}
                </div>
              </div>
              <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)", whiteSpace: "nowrap" }}>{formatWhen(a.timestamp, now)}</span>
            </button>
          ))}
          {history.length > 5 && (
            <button onClick={() => setShowAll(!showAll)} style={buttonStyle("secondary", { full: true, small: true })}>
              {showAll ? t("Show less") : t("Show all ({count})", { count: history.length })}
            </button>
          )}
        </div>
      )}
      {asking && <OutcomeSheet key={asking._id} alert={asking} now={now} onClose={closeSheet} />}
    </Screen>
  );
}
