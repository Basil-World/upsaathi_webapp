"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { reminderText } from "../../convex/language";
import { Check, X } from "lucide-react";
import { AlertIcon, alertLook } from "@/components/AlertIcon";
import { MedicineAnswer } from "@/components/Medicine";
import { buttonStyle } from "@/components/ui";
import { alertRoute, alertTitle, formatAgo, isActiveAlert, lastSeenAt, reminderMessage, useNow } from "@/utils/alertDisplay";
import { announceOnce, isClosed, readClosedAt, saveClosedAt } from "@/utils/alertMemory";
import { t, type Key } from "@/i18n";

export default function GlobalAlertIsland() {
  const pathname = usePathname();
  const alerts = useQuery(api.alerts.getAlerts);
  const now = useNow(15_000);
  const resolveAlert = useMutation(api.alerts.resolveAlert);
  const [closedReminders, setClosedReminders] = useState<string[]>([]);
  const [closedAt, setClosedAt] = useState(readClosedAt);

  // Skip only the kind this page already shows, so a fall still appears over the cry alarm. Falls come first.
  const waiting = (alerts ?? []).filter((a) =>
    alertRoute(a.type) !== pathname && isActiveAlert(a, now) && !closedReminders.includes(a._id) && !isClosed(a, closedAt) &&
    !(a.medicine !== undefined && pathname === "/alerts"), // answered on the page itself
  );
  const activeAlert = waiting.find((a) => a.type === "fall_detection") ?? waiting.find((a) => a.type !== "reminder") ?? waiting[0];

  // Speak once per new alert (a cry episode keeps the same id while it repeats)
  useEffect(() => {
    if (!activeAlert) return;
    const words: Key | null = activeAlert.type === "fall_detection" ? "Fall detected. Fall detected." : activeAlert.type === "reminder" ? null : "Cry detected. Cry detected.";
    if (words) announceOnce(activeAlert._id, t(words), words);
    else announceOnce(activeAlert._id, reminderMessage(activeAlert), activeAlert.said && reminderText(activeAlert.said, "en"));
  }, [activeAlert]);

  // Home and Notifications show cries and falls themselves, at the top of the page
  if (!activeAlert || ((pathname === "/" || pathname === "/alerts") && activeAlert.type !== "reminder")) return null;

  const { type } = activeAlert;
  const reminder = type === "reminder";
  const { medicine } = activeAlert;
  const look = alertLook(medicine === undefined ? type : "medicine");
  const close = () => {
    if (reminder) {
      setClosedReminders((ids) => [...ids, activeAlert._id]);
      // Closed is done, except for medicine: that stays listed until someone answers
      if (medicine === undefined) void resolveAlert({ id: activeAlert._id });
    } else {
      // Stays quiet for repeats of this event, and stays listed until someone has checked
      const next = { ...closedAt, [type]: Date.now() };
      setClosedAt(next);
      saveClosedAt(next);
    }
  };
  const times = type === "cry_detection" && (activeAlert.count ?? 1) > 1 ? ` · ${t("heard {count} times", { count: activeAlert.count ?? 1 })}` : "";

  return (
    <div style={{ position: "fixed", top: "calc(12px + env(safe-area-inset-top))", left: 0, right: 0, zIndex: 99999, display: "flex", justifyContent: "center", padding: "0 12px", pointerEvents: "none" }}>
      <div role="alert" className="alert-card" style={{ pointerEvents: "auto", width: "100%", maxWidth: "440px", padding: "14px", borderRadius: "28px", backgroundColor: "rgba(255,255,255,0.95)", backdropFilter: "blur(20px)", color: "var(--text-main)", border: `2px solid ${look.color}`, boxShadow: "0 14px 36px rgba(15,23,42,0.28)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <AlertIcon type={medicine === undefined ? type : "medicine"} live />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: "1.1rem", fontWeight: 800, color: look.color }}>{medicine === undefined ? alertTitle(type) : t("Medicine time")}</div>
            <div style={{ fontSize: "0.9rem", overflowWrap: "anywhere" }}>{reminder ? reminderMessage(activeAlert) : `${formatAgo(lastSeenAt(activeAlert), now)}${times}`}</div>
          </div>
          {(!reminder || medicine !== undefined) && <button type="button" onClick={close} aria-label={t("Close")} style={{ width: "44px", height: "44px", marginRight: "-6px", display: "grid", placeItems: "center", background: "none", border: "none", color: "#475569", cursor: "pointer", flexShrink: 0 }}><X size={20} /></button>}
        </div>
        {medicine !== undefined ? (
          <div style={{ marginTop: "12px" }}><MedicineAnswer key={activeAlert._id} id={activeAlert._id} name={medicine} /></div>
        ) : <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
          {reminder && <button type="button" onClick={close} style={{ ...buttonStyle("success", { small: true }), flex: 1 }}><Check size={18} />{" "}{t("Done")}</button>}
          <Link href={alertRoute(type)} style={{ ...buttonStyle(reminder ? "secondary" : "danger", { small: true }), flex: 1, textDecoration: "none", ...(reminder ? {} : { backgroundColor: look.color }) }}>{reminder ? t("See reminders") : t("Check now")}</Link>
        </div>}
      </div>
    </div>
  );
}
