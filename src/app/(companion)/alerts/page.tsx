"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { Check, ChevronDown, ChevronRight, ChevronUp } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Doc } from "../../../../convex/_generated/dataModel";
import { AlertIcon, alertLook } from "@/components/AlertIcon";
import { MedicineCard } from "@/components/Medicine";
import { OutcomeSheet } from "@/components/OutcomeSheet";
import { Penguin } from "@/components/play/kit";
import { PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";
import { alertRoute, alertTitle, formatWhen, isActiveAlert, lastSeenAt, reminderMessage, useNow } from "@/utils/alertDisplay";
import { t } from "@/i18n";

type Alert = Doc<"alerts">;
const SHOWN = 5;

/** A cry or fall nobody has checked yet. */
function CheckCard({ alert, now, onAnswer }: { alert: Alert; now: number; onAnswer: (alert: Alert) => void }) {
  const live = isActiveAlert(alert, now);
  const { color } = alertLook(alert.type);
  const count = alert.count ?? 1;
  return (
    <article style={{ ...cardStyle, padding: "14px", border: `2px solid ${live ? color : "transparent"}` }}>
      <Link href={alertRoute(alert.type)} style={{ display: "flex", alignItems: "center", gap: "12px", color: "inherit", textDecoration: "none" }}>
        <AlertIcon type={alert.type} live={live} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: "1.05rem", fontWeight: 700 }}>{alertTitle(alert.type)}</span>
          <span style={{ fontSize: "0.88rem", color: "#475569" }}>{live && <strong style={{ color }}>{t("Now ·")}{" "}</strong>}{formatWhen(lastSeenAt(alert), now)}{count > 1 && t(" · {count} times", { count })}</span>
        </span>
        <ChevronRight size={20} color={colors.muted} />
      </Link>
      {live
        ? <Link href={alertRoute(alert.type)} style={{ ...buttonStyle("danger", { small: true, full: true }), backgroundColor: color, marginTop: "12px", textDecoration: "none" }}>{t("Check now")}</Link>
        : <button onClick={() => onAnswer(alert)} style={{ ...buttonStyle("secondary", { small: true, full: true }), marginTop: "12px" }}>{t("What happened?")}</button>}
    </article>
  );
}

function ReminderRow({ alert, now, first }: { alert: Alert; now: number; first: boolean }) {
  const resolve = useMutation(api.alerts.resolveAlert);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const done = async () => {
    setState("busy");
    try {
      await resolve({ id: alert._id });
    } catch {
      setState("failed");
    }
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 0", borderTop: first ? undefined : `1px solid ${colors.border}` }}>
      <AlertIcon type="reminder" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{reminderMessage(alert)}</div>
        <div role={state === "failed" ? "alert" : undefined} style={{ fontSize: "0.88rem", color: state === "failed" ? colors.danger : "#475569" }}>{state === "failed" ? t("That didn't save. Try again.") : formatWhen(alert.timestamp, now)}</div>
      </div>
      <button onClick={() => void done()} disabled={state === "busy"} aria-label={t("Done: {message}", { message: reminderMessage(alert) })} style={{ width: "44px", height: "44px", borderRadius: "50%", display: "grid", placeItems: "center", border: `2px solid ${colors.success}`, backgroundColor: "#fff", color: colors.success, cursor: "pointer", flexShrink: 0, opacity: state === "busy" ? 0.5 : 1 }}><Check size={20} strokeWidth={3} /></button>
    </div>
  );
}

function More({ hidden, open, onClick }: { hidden: number; open: boolean; onClick: () => void }) {
  if (hidden <= 0) return null;
  return <button onClick={onClick} aria-expanded={open} style={{ ...buttonStyle("secondary", { small: true, full: true }) }}>{open ? <>{t("Show less")}{" "}<ChevronUp size={18} /></> : <>{t("Show {hidden} more", { hidden })} <ChevronDown size={18} /></>}</button>;
}

const heading = { margin: 0, fontSize: "1.05rem" } as const;

export default function AlertsPage() {
  const alerts = useQuery(api.alerts.getAlerts);
  const now = useNow(30_000);
  const clear = useMutation(api.alerts.resolveAllOfType);
  const [clearing, setClearing] = useState<"idle" | "busy" | "failed">("idle");
  const [asking, setAsking] = useState<Alert | null>(null); // "What happened?"
  const closeSheet = useCallback(() => setAsking(null), []);
  const [allChecks, setAllChecks] = useState(false);
  const [allReminders, setAllReminders] = useState(false);

  const medicines = (alerts ?? []).filter((a) => a.medicine !== undefined);
  const reminders = (alerts ?? []).filter((a) => a.type === "reminder" && a.medicine === undefined);
  const checks = (alerts ?? []).filter((a) => a.type !== "reminder").sort((a, b) => Number(isActiveAlert(b, now)) - Number(isActiveAlert(a, now)) || lastSeenAt(b) - lastSeenAt(a));

  const clearReminders = async () => {
    setClearing("busy");
    try {
      await clear({ type: "reminder" });
      setClearing("idle");
    } catch {
      setClearing("failed");
    }
  };

  return (
    <Screen>
      <PageHeader title={t("Notifications")} backHref="/" />
      {!alerts && <p role="status" style={{ textAlign: "center" }}>{t("Loading…")}</p>}
      {alerts?.length === 0 && (
        <div style={{ ...cardStyle, padding: "28px 20px", textAlign: "center" }}>
          <Penguin height={150} />
          <h2 style={{ margin: "8px 0 2px", fontSize: "1.25rem" }}>{t("All caught up!")}</h2>
          <p style={{ margin: 0 }}>{t("New cries, falls and reminders show here.")}</p>
        </div>
      )}

      {checks.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h2 style={heading}>{t("Needs a check ({count})", { count: checks.length })}</h2>
          {(allChecks ? checks : checks.slice(0, SHOWN)).map((a) => <CheckCard key={a._id} alert={a} now={now} onAnswer={setAsking} />)}
          <More hidden={checks.length - SHOWN} open={allChecks} onClick={() => setAllChecks(!allChecks)} />
        </section>
      )}

      {medicines.length > 0 && (
        <section style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <h2 style={heading}>{t("Medicine ({count})", { count: medicines.length })}</h2>
          {medicines.map((a) => <MedicineCard key={a._id} alert={a} now={now} />)}
        </section>
      )}

      {reminders.length > 0 && (
        <section>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
            <h2 style={heading}>{t("Reminders ({count})", { count: reminders.length })}</h2>
            {reminders.length > 1 && <button onClick={() => void clearReminders()} disabled={clearing === "busy"} style={{ minHeight: "44px", padding: "0 4px", background: "none", border: "none", font: "inherit", fontSize: "0.9rem", fontWeight: 700, color: colors.primary, cursor: "pointer" }}>{clearing === "busy" ? t("Clearing…") : t("Clear all {count}", { count: reminders.length })}</button>}
          </div>
          {clearing === "failed" && <p role="alert" style={{ margin: "0 0 8px", color: colors.danger, fontSize: "0.9rem" }}>{t("That didn't work. Check your connection and try again.")}</p>}
          <div style={{ ...cardStyle, padding: "2px 14px" }}>
            {(allReminders ? reminders : reminders.slice(0, SHOWN)).map((a, i) => <ReminderRow key={a._id} alert={a} now={now} first={i === 0} />)}
          </div>
          <More hidden={reminders.length - SHOWN} open={allReminders} onClick={() => setAllReminders(!allReminders)} />
        </section>
      )}
      {asking && <OutcomeSheet key={asking._id} alert={asking} now={now} onClose={closeSheet} />}
    </Screen>
  );
}
