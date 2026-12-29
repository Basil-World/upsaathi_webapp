"use client";

import { useEffect, useState } from "react";
import { useMutation } from "convex/react";
import { Pill, Volume2, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { isMedicine } from "../../convex/alertRules";
import type { Doc } from "../../convex/_generated/dataModel";
import { dateText, isoDate, nextHour } from "@/utils/reminderList";
import { buttonStyle, colors, inputStyle, roundIconButton } from "@/components/ui";
import { t, translate, type Key } from "@/i18n";
import { reminderText } from "../../convex/language";
import { useTeddyLanguage } from "@/hooks/useTeddyLanguage";

export const REMINDER_TYPES: Key[] = ["Important", "General", "Daily Task"];

const QUICK: { icon: string; title: Key }[] = [
  { icon: "🍽️", title: "Food" },
  { icon: "💊", title: "Medicine" },
  { icon: "💧", title: "Water" },
  { icon: "😴", title: "Nap" },
  { icon: "🛁", title: "Bath" },
  { icon: "🧸", title: "Play" },
  { icon: "🗣️", title: "Therapy" },
  { icon: "🎒", title: "School" },
];
const ICONS = [...QUICK.map((q) => q.icon), "🚽", "🛒", "📖", "⏰"];

const labelStyle: React.CSSProperties = { display: "block", fontSize: "0.85rem", fontWeight: 600, color: "#475569", marginBottom: "6px" };

export const chipStyle = (on: boolean): React.CSSProperties => ({
  minHeight: "44px",
  minWidth: "44px",
  padding: "8px 13px",
  borderRadius: "999px",
  border: "none",
  font: "inherit",
  fontSize: "0.85rem",
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap",
  flexShrink: 0,
  backgroundColor: on ? colors.primary : "rgba(255,255,255,0.8)",
  boxShadow: on ? undefined : "inset 0 0 0 1px rgba(0,89,153,0.2)",
  color: on ? "#fff" : "#475569",
});

/** Absolute ms for the picked date + time in this phone's timezone */
const toFireAt = (iso: string, time: string) => {
  const [year, month, day] = iso.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime();
};

/** The form as it was. A finished reminder keeps its time, but starts from today. */
function startFrom({ title, icon, type, repeatDaily = false, time, fireAt = 0 }: Doc<"reminders">) {
  return { title, icon, type, repeatDaily, time, rawDate: isoDate(new Date(Math.max(fireAt, Date.now()))) };
}

/** New reminder, or changes to one, from the bottom of the screen. */
export function ReminderSheet({ reminder, onClose }: { reminder?: Doc<"reminders">; onClose: () => void }) {
  const updateReminder = useMutation(api.reminders.updateReminder);
  const addReminder = useMutation(api.reminders.addReminder);
  const [form, setForm] = useState(() => ({ title: "", icon: "⏰", type: REMINDER_TYPES[0], repeatDaily: false, ...nextHour(Date.now()), ...(reminder && startFrom(reminder)) }));
  const quick = QUICK.map((q) => ({ icon: q.icon, title: t(q.title) }));
  const teddyLanguage = useTeddyLanguage();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = (part: Partial<typeof form>) => setForm((f) => ({ ...f, ...part }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind must not scroll along
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [onClose]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const fireAt = toFireAt(form.rawDate, form.time);
    try {
      const fields = {
        title: form.title,
        time: form.time,
        date: form.repeatDaily ? "Every day" : dateText(fireAt),
        icon: form.icon,
        type: form.type,
        fireAt,
        repeatDaily: form.repeatDaily,
      };
      await (reminder ? updateReminder({ id: reminder._id, ...fields }) : addReminder(fields));
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setError(translate(message.match(/Uncaught Error: (.*)/)?.[1] ?? "That didn't save. Check your connection and try again."));
      setSaving(false);
    }
  };

  return (
    <div onClick={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, backgroundColor: "rgba(15,23,42,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 9999 }}>
      <form role="dialog" aria-modal="true" aria-label={reminder ? t("Change reminder") : t("New reminder")} onSubmit={save} style={{ backgroundColor: "#fff", borderRadius: "28px 28px 0 0", padding: "20px 20px 0", width: "100%", maxWidth: "480px", maxHeight: "92dvh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>{reminder ? t("Change reminder") : t("New reminder")}</h2>
          <button type="button" onClick={onClose} aria-label={t("Close")} style={roundIconButton}><X size={20} /></button>
        </div>

        <div role="group" aria-label={t("Quick choices")} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" }}>
          {quick.map((q) => {
            const on = form.title === q.title;
            return (
              <button key={q.title} type="button" aria-pressed={on} onClick={() => change(q)} style={{ font: "inherit", fontSize: "0.82rem", fontWeight: 600, color: "var(--text-main)", padding: "10px 2px 8px", borderRadius: "16px", border: `2px solid ${on ? colors.primary : "transparent"}`, backgroundColor: on ? colors.primarySoft : "#F8FAFC", cursor: "pointer" }}>
                <span aria-hidden style={{ display: "block", fontSize: "1.5rem", lineHeight: 1.3 }}>{q.icon}</span>
                {q.title}
              </button>
            );
          })}
        </div>

        <label>
          <span style={labelStyle}>{t("What for?")}</span>
          <input type="text" value={form.title} onChange={(e) => change({ title: e.target.value })} placeholder={t("Pick one above or type your own")} maxLength={100} style={inputStyle} required />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: form.repeatDaily ? "1fr" : "1fr 1fr", gap: "12px" }}>
          <label style={{ minWidth: 0 }}>
            <span style={labelStyle}>{t("Time")}</span>
            <input type="time" value={form.time} onChange={(e) => change({ time: e.target.value })} style={inputStyle} required />
          </label>
          {!form.repeatDaily && (
            <label style={{ minWidth: 0 }}>
              <span style={labelStyle}>{t("Date")}</span>
              <input type="date" value={form.rawDate} min={isoDate(new Date())} onChange={(e) => change({ rawDate: e.target.value })} style={inputStyle} required />
            </label>
          )}
        </div>

        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontWeight: 600, cursor: "pointer" }}>
          {t("Repeat every day")}
          <input type="checkbox" checked={form.repeatDaily} onChange={(e) => change({ repeatDaily: e.target.checked })} style={{ width: "22px", height: "22px", accentColor: colors.primary }} />
        </label>

        <div>
          <span style={labelStyle}>{t("Picture")}</span>
          <div role="group" aria-label={t("Picture")} style={{ display: "flex", gap: "6px", overflowX: "auto", scrollbarWidth: "none", margin: "0 -20px", padding: "2px 20px" }}>
            {ICONS.map((icon) => (
              <button key={icon} type="button" aria-label={icon} aria-pressed={form.icon === icon} onClick={() => change({ icon })} style={{ width: "44px", height: "44px", flexShrink: 0, fontSize: "1.3rem", borderRadius: "14px", border: `2px solid ${form.icon === icon ? colors.primary : "transparent"}`, backgroundColor: form.icon === icon ? colors.primarySoft : "#F8FAFC", cursor: "pointer" }}>{icon}</button>
            ))}
          </div>
        </div>

        <div>
          <span style={labelStyle}>{t("Kind")}</span>
          <div role="group" aria-label={t("Kind")} style={{ display: "flex", gap: "8px" }}>
            {REMINDER_TYPES.map((type) => <button key={type} type="button" aria-pressed={form.type === type} onClick={() => change({ type })} style={chipStyle(form.type === type)}>{t(type)}</button>)}
          </div>
        </div>

        {form.title.trim() && (
          <div style={{ display: "flex", gap: "10px", padding: "12px 14px", borderRadius: "14px", backgroundColor: colors.primarySoft, color: "#004E87", fontSize: "0.9rem" }}>
            <Volume2 size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
            <span>{t("The teddy will say: “{sentence}”", { sentence: reminderText({ time: form.time, title: form.title.trim() }, teddyLanguage) })}</span>
          </div>
        )}
        {isMedicine(form) && (
          <div style={{ display: "flex", gap: "10px", fontSize: "0.9rem", color: "#475569" }}>
            <Pill size={18} style={{ flexShrink: 0, marginTop: "2px" }} />
            <span>{t("At this time the app asks if it was given, and keeps your answer for the report.")}</span>
          </div>
        )}
        <div style={{ position: "sticky", bottom: 0, margin: "0 -20px", padding: "10px 20px calc(16px + env(safe-area-inset-bottom))", backgroundColor: "#fff" }}>
          {error && <div role="alert" style={{ color: colors.danger, fontSize: "0.9rem", marginBottom: "8px" }}>{error}</div>}
          <button type="submit" disabled={saving} style={buttonStyle("primary", { full: true })}>{saving ? t("Saving…") : reminder ? t("Save changes") : t("Save reminder")}</button>
        </div>
      </form>
    </div>
  );
}
