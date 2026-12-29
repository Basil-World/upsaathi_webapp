"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { ChevronDown, Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { isMedicine } from "../../../../convex/alertRules";
import type { Doc } from "../../../../convex/_generated/dataModel";
import { WaitingMedicines } from "@/components/Medicine";
import { REMINDER_TYPES, ReminderSheet, chipStyle } from "@/components/ReminderSheet";
import { TopIcons } from "@/components/TopIcons";
import { EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";
import { useNow } from "@/utils/alertDisplay";
import { clock, dayLabel, inText, splitReminders, type Upcoming } from "@/utils/reminderList";
import { teddyStatus } from "@/utils/teddyStatus";
import { t } from "@/i18n";

type Reminder = Doc<"reminders">;

export default function RemindersPage() {
  const now = useNow(15_000);
  const reminders = useQuery(api.reminders.getReminders, {});
  const teddy = teddyStatus(useQuery(api.health.getSystemStatus)?.devices, now).status;
  const [type, setType] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Reminder | "new" | null>(null);
  const close = useCallback(() => setSheet(null), []);

  const { next } = splitReminders(reminders ?? [], now);
  const { days, done } = splitReminders((reminders ?? []).filter((r) => !type || r.type === type), now);

  return (
    <Screen>
      <PageHeader title={t("Reminders")} tab right={<TopIcons />} />

      <WaitingMedicines now={now} />
      {next && <NextCard reminder={next} now={now} teddyOff={teddy === "offline" || teddy === "never"} />}
      <button onClick={() => setSheet("new")} style={buttonStyle("primary", { full: true })}><Plus size={20} />{" "}{t("Add reminder")}</button>

      {reminders && reminders.length > 0 && (
        <div role="group" aria-label={t("Kind of reminder")} style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", margin: "0 -20px", padding: "0 20px" }}>
          {[null, ...REMINDER_TYPES].map((kind) => <button key={kind} aria-pressed={type === kind} onClick={() => setType(kind)} style={chipStyle(type === kind)}>{t(kind ?? "All")}</button>)}
        </div>
      )}

      {reminders === undefined ? (
        <EmptyState>{t("Loading…")}</EmptyState>
      ) : days.length === 0 ? (
        <EmptyState>
          <div aria-hidden style={{ fontSize: "2.6rem", lineHeight: 1.3 }}>⏰</div>
          <div style={{ fontWeight: 700, color: "var(--text-main)" }}>{t("Nothing coming up")}</div>
          {type ? t("Nothing of this kind is waiting.") : t("Add food, medicine or nap times and the teddy will say them aloud.")}
        </EmptyState>
      ) : (
        days.map((day) => (
          <section key={day.label}>
            <h2 style={{ margin: "4px 2px 8px", fontSize: "1.05rem" }}>{day.label}</h2>
            <List>{day.items.map((r) => <Row key={r._id} reminder={r} now={now} time={clock(r.fireAt)} onEdit={setSheet} />)}</List>
          </section>
        ))
      )}

      {(reminders ?? []).some((r) => isMedicine(r)) && <Link href="/report" style={{ ...buttonStyle("secondary", { full: true, small: true }), textDecoration: "none" }}>{t("See what medicine was given")}</Link>}
      {done.length > 0 && <Done items={done} now={now} onEdit={setSheet} />}
      {sheet && <ReminderSheet reminder={sheet === "new" ? undefined : sheet} onClose={close} />}
    </Screen>
  );
}

function NextCard({ reminder, now, teddyOff }: { reminder: Upcoming; now: number; teddyOff: boolean }) {
  return (
    <div style={{ borderRadius: "24px", padding: "18px", color: "#fff", background: "linear-gradient(130deg, #213592, #005999)", boxShadow: "0 8px 20px rgba(33,53,146,0.25)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{t("Next · {soon}", { soon: inText(reminder.fireAt, now) })}</div>
          <div style={{ fontSize: "2.1rem", fontWeight: 800, lineHeight: 1.2 }}>{clock(reminder.fireAt)}</div>
          <div style={{ fontSize: "1.05rem", fontWeight: 600, overflowWrap: "anywhere" }}>{reminder.title}</div>
        </div>
        <span aria-hidden style={{ width: "72px", height: "72px", borderRadius: "24px", backgroundColor: "rgba(255,255,255,0.18)", display: "grid", placeItems: "center", fontSize: "2.3rem", flexShrink: 0 }}>{reminder.icon}</span>
      </div>
      <div style={{ marginTop: "12px", paddingTop: "10px", borderTop: "1px solid rgba(255,255,255,0.25)", fontSize: "0.85rem" }}>
        {teddyOff ? t("The teddy is offline now. It can only say this once it is back on.") : t("The teddy will say this aloud.")}
      </div>
    </div>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul style={{ ...cardStyle, padding: "4px 14px", listStyle: "none" }}>{children}</ul>;
}

function Row({ reminder, now, time, faded, onEdit }: { reminder: Reminder; now: number; time: string; faded?: boolean; onEdit: (r: Reminder) => void }) {
  const deleteReminder = useMutation(api.reminders.deleteReminder);
  const [state, setState] = useState<"idle" | "asking" | "deleting" | "failed">("idle");
  const remove = async () => {
    setState("deleting");
    try {
      await deleteReminder({ id: reminder._id });
    } catch {
      setState("failed");
    }
  };
  return (
    <li className="reminder-row" style={{ padding: "10px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <span aria-hidden style={{ width: "44px", height: "44px", borderRadius: "14px", backgroundColor: faded ? "#F1F5F9" : colors.primarySoft, display: "grid", placeItems: "center", fontSize: "1.4rem", flexShrink: 0, filter: faded ? "grayscale(1)" : undefined }}>{reminder.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, overflowWrap: "anywhere", color: faded ? "#475569" : undefined }}>{reminder.title}</div>
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: "8px", fontSize: "0.82rem", color: "#475569" }}>
            <span style={{ fontWeight: 700, color: faded ? undefined : colors.primary }}>{time}</span>
            {reminder.repeatDaily && <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}><Repeat size={12} />{" "}{t("Every day")}</span>}
          </div>
          {reminder.missedAt !== undefined && <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "#9A4006" }}>{t("The teddy was offline and didn't say this")}{reminder.repeatDaily && ` (${dayLabel(reminder.missedAt, now)})`}</div>}
        </div>
        {state === "idle" && (
          <button onClick={() => onEdit(reminder)} aria-label={t("Change {title}", { title: reminder.title })} style={{ width: "44px", height: "44px", marginRight: "-12px", display: "grid", placeItems: "center", background: "none", border: "none", cursor: "pointer", color: "#475569", flexShrink: 0 }}><Pencil size={18} /></button>
        )}
        {state === "idle" && (
          <button onClick={() => setState("asking")} aria-label={t("Delete {title}", { title: reminder.title })} style={{ width: "44px", height: "44px", marginRight: "-10px", display: "grid", placeItems: "center", background: "none", border: "none", cursor: "pointer", color: "#64748B", flexShrink: 0 }}><Trash2 size={18} /></button>
        )}
      </div>
      {state !== "idle" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
          <span role="status" style={{ flex: 1, fontSize: "0.85rem", color: state === "failed" ? colors.danger : "#475569" }}>{state === "failed" ? t("That didn't work. Try again?") : reminder.repeatDaily ? t("Delete for every day?") : t("Delete this?")}</span>
          <button onClick={() => setState("idle")} disabled={state === "deleting"} style={buttonStyle("secondary", { small: true })}>{t("Keep")}</button>
          <button onClick={() => void remove()} disabled={state === "deleting"} style={buttonStyle("danger", { small: true })}>{state === "deleting" ? t("Deleting…") : t("Delete")}</button>
        </div>
      )}
    </li>
  );
}

const SHOWN = 10;

function Done({ items, now, onEdit }: { items: Reminder[]; now: number; onEdit: (r: Reminder) => void }) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  return (
    <section>
      <button onClick={() => setOpen(!open)} aria-expanded={open} style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 2px", background: "none", border: "none", font: "inherit", fontWeight: 700, color: "#475569", cursor: "pointer" }}>
        {t("Finished ({count})", { count: items.length })}
        <ChevronDown size={20} style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform 0.2s" }} />
      </button>
      {open && (
        <List>
          {(all ? items : items.slice(0, SHOWN)).map((r) => <Row key={r._id} reminder={r} now={now} onEdit={onEdit} faded time={r.fireAt ? `${dayLabel(r.fireAt, now)}, ${clock(r.fireAt)}` : `${r.date}, ${r.time}`} />)}
        </List>
      )}
      {open && !all && items.length > SHOWN && <button onClick={() => setAll(true)} style={{ ...buttonStyle("secondary", { full: true, small: true }), marginTop: "10px" }}>{t("Show all {count}", { count: items.length })}</button>}
    </section>
  );
}
