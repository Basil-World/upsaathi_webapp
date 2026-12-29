"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { AlertTriangle, ChevronLeft, ChevronRight, Printer } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { OUTCOMES, outcomeOf } from "../../../../convex/alertRules";
import { BarChart, CRY_COLOR } from "@/components/BarChart";
import { MedicineAnswer } from "@/components/Medicine";
import { Segmented } from "@/components/Segmented";
import { useWeekReport } from "@/hooks/useWeekReport";
import { formatWhen, useNow } from "@/utils/alertDisplay";
import { comparedText, dayName, perWeek, reportEnd, type WeekReport } from "@/utils/weekReport";
import { Contained, EmptyState, PageHeader, Screen, buttonStyle, cardStyle, roundIconButton } from "@/components/ui";

const BUSIEST = { Night: "at night, midnight to 6 AM", Morning: "in the morning, 6 AM to noon", Afternoon: "in the afternoon, noon to 6 PM", Evening: "in the evening, 6 PM to midnight" };
const HOURS = ["12am", "3am", "6am", "9am", "12pm", "3pm", "6pm", "9pm"];
type Period = "day" | "week" | "month";
const PERIODS: Record<Period, { days: number; name: string; bars: string; before: string }> = {
  day: { days: 1, name: "Day", bars: "Cries through the day", before: "the day before" },
  week: { days: 7, name: "Week", bars: "Cries each day", before: "the week before" },
  month: { days: 28, name: "Month", bars: "Cries each week", before: "the 4 weeks before" },
};
const FURTHEST_DAYS = 84; // how far back the arrows go

const day = (ms: number) => new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
const times = (n: number) => (n === 1 ? "Once" : `${n} times`);

function titleOf(period: Period, back: number, from: number, to: number) {
  if (back === 0) return { day: "Today", week: "Last 7 days", month: "Last 4 weeks" }[period];
  if (period === "day") return back === 1 ? "Yesterday" : dayName(from, "long");
  return `${day(from)} to ${day(to)}`;
}

function Card({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <section className="report-card" style={cardStyle}>
      <h2 style={{ margin: 0, fontSize: "1rem" }}>{title}</h2>
      {text && <p style={{ margin: "2px 0 0", fontSize: "0.9rem" }}>{text}</p>}
      {children}
    </section>
  );
}

function listening(r: WeekReport) {
  if (r.trackedFrom === null || r.trackedFrom > r.days[0] + r.days.length * 864e5) return "Not recorded for this time.";
  const from = r.fullyTracked ? "" : ` Recorded since ${day(r.trackedFrom)}.`;
  if (r.offlineDays.length === 0) return `Connected the whole time.${from}`;
  const days = r.days.length === 1 ? "the day" : r.days.length > 7 ? `${r.offlineDays.length} of ${r.days.length} days` : r.offlineDays.map((d) => dayName(d, "long")).join(", ");
  return `Offline for some or all of ${days}. Cries and falls then may be missing.${from}`;
}

/** Only on paper: whose report this is, and what it can't tell. */
function PaperHeading({ from, to }: { from: number; to: number }) {
  const child = useQuery(api.childProfile.get);
  const end = new Date(to).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  return (
    <div className="print-only">
      <h1 style={{ margin: 0, fontSize: "1.5rem" }}>Upsaathi report{child ? `: ${child.name}${child.age === undefined ? "" : `, age ${child.age}`}` : ""}</h1>
      <p style={{ margin: "4px 0 0" }}>{day(from) === day(to) ? end : `${day(from)} to ${end}`}</p>
      <p style={{ margin: "4px 0 0", fontSize: "0.85rem" }}>Counted by a teddy&apos;s sensors, which can miss cries and falls or report them by mistake. This is not a medical record or a diagnosis.</p>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div style={{ flex: 1, textAlign: "center" }}>
      <div style={{ fontSize: "1.7rem", fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{label}</div>
    </div>
  );
}

const MEDICINES_SHOWN = 6;

/** What was tapped for each medicine reminder. Tapping a row changes the answer. */
function MedicineRecord({ report, now }: { report: WeekReport; now: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { medicine, given, notGiven } = report;
  const silent = medicine.length - given - notGiven;
  const parts = [`Given ${given} of ${medicine.length}`, notGiven > 0 && `not given ${notGiven}`, silent > 0 && `no answer ${silent}`].filter(Boolean);
  return (
    <Card title="Medicine" text={`${parts.join(", ")}.`}>
      <ul style={{ listStyle: "none", margin: "8px 0 0", padding: 0 }}>
        {medicine.map((m, i) => {
          const colour = m.outcome === "given" ? "#15803D" : m.outcome === "not_given" ? "#B91C1C" : "#9A4006";
          return (
            <li key={m.id} className={!all && i >= MEDICINES_SHOWN ? "print-only" : undefined}>
              <button onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id} style={{ width: "100%", minHeight: "48px", display: "flex", alignItems: "center", gap: "10px", padding: "6px 0", background: "none", border: "none", font: "inherit", fontSize: "0.9rem", color: "inherit", textAlign: "left", cursor: "pointer" }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 600, overflowWrap: "anywhere" }}>{m.name}</span>
                  <span style={{ fontSize: "0.85rem", color: "#475569" }}>{dayName(m.at)}, {formatWhen(m.at, now)}</span>
                </span>
                <span style={{ textAlign: "right", fontWeight: 600, color: colour }}>
                  {outcomeOf("reminder", m.outcome)?.label ?? "No answer"}
                  {m.answeredAt !== undefined && <span style={{ display: "block", fontSize: "0.82rem", fontWeight: 400, color: "#475569" }}>marked {formatWhen(m.answeredAt, m.at)}{m.answeredBy && ` by ${m.answeredBy}`}</span>}
                </span>
              </button>
              {open === m.id && <div className="no-print" style={{ padding: "4px 0 12px" }}><MedicineAnswer id={m.id as Id<"alerts">} name={m.name} outcome={m.outcome} onSaved={() => setOpen(null)} /></div>}
            </li>
          );
        })}
      </ul>
      {medicine.length > MEDICINES_SHOWN && <button className="no-print" onClick={() => setAll(!all)} aria-expanded={all} style={buttonStyle("secondary", { full: true, small: true })}>{all ? "Show less" : `Show all ${medicine.length}`}</button>}
      <p style={{ margin: "10px 0 0", fontSize: "0.85rem", color: "#475569" }}>Marked by hand in the app. The teddy can&apos;t check it. Follow your doctor&apos;s advice about missed medicine.</p>
    </Card>
  );
}

function Report({ period, back, onBack }: { period: Period; back: number; onBack: (back: number) => void }) {
  const now = useNow(60_000);
  const { days, bars: barsTitle, before } = PERIODS[period];
  const end = reportEnd(now, days, back);
  const r = useWeekReport(now, days, back);
  const from = r?.days[0];
  const compared = period === "day" && back === 0 ? "yesterday by this time" : before;
  const bars = !r
    ? []
    : period === "day"
      ? r.cryHours.map((value, i) => ({ key: HOURS[i], label: HOURS[i], value }))
      : period === "week"
        ? r.days.map((d, i) => ({ key: day(d), label: dayName(d), value: r.cries.perDay[i] }))
        : perWeek(r.cries.perDay).map((value, w) => ({ key: day(r.days[w * 7]), label: `${day(r.days[w * 7])}`, value }));
  const answered = r?.reasons.reduce((n, x) => n + x.count, 0) ?? 0;
  const early = (back + 2) * days > FURTHEST_DAYS + days;
  return (
    <>
      <div className="no-print" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        <button onClick={() => onBack(back + 1)} disabled={early} aria-label="Earlier" style={{ ...roundIconButton, opacity: early ? 0.4 : 1 }}><ChevronLeft size={20} /></button>
        <div role="status" style={{ flex: 1, textAlign: "center" }}>
          <div style={{ fontSize: "1.1rem", fontWeight: 700 }}>{from === undefined ? "Loading…" : titleOf(period, back, from, end)}</div>
          {from !== undefined && (period === "day" || back === 0) && <div style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>{period === "day" ? day(from) : `${day(from)} to ${day(end)}`}</div>}
        </div>
        <button onClick={() => onBack(back - 1)} disabled={back === 0} aria-label="Later" style={{ ...roundIconButton, opacity: back === 0 ? 0.4 : 1 }}><ChevronRight size={20} /></button>
      </div>
      {r && (
        <>
          <PaperHeading from={r.days[0]} to={end} />
          <section className="report-card" aria-label="In short" style={{ ...cardStyle, display: "flex", padding: "14px 8px" }}>
            <Stat value={r.cries.total} label={r.cries.total === 1 ? "cry" : "cries"} />
            <Stat value={r.falls.total} label={r.falls.total === 1 ? "fall" : "falls"} />
            <Stat value={r.falseAlarms} label={r.falseAlarms === 1 ? "false alarm" : "false alarms"} />
          </section>
          <Card title={barsTitle} text={`${comparedText(r.cries, compared, r.comparable)}.`}>
            <BarChart large bars={bars} color={CRY_COLOR} max={Math.max(...bars.map((b) => b.value))} summary={bars.map((b) => `${b.key} ${b.value}`).join(", ")} />
          </Card>
          {r.cries.total > 0 && (
            <Card title="Why your child cried" text={answered ? `You answered for ${answered} of ${r.cries.total}.` : "No answers yet. After an alert, say what happened and it shows here."}>
              {r.reasons.map(({ outcome, count }) => {
                const o = OUTCOMES.cry_detection[outcome];
                return o && (
                  <div key={outcome} style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "10px", fontSize: "0.9rem" }}>
                    <span aria-hidden style={{ fontSize: "1.2rem" }}>{o.icon}</span>
                    <span style={{ width: "132px" }}>{o.label}</span>
                    <span aria-hidden style={{ flex: 1 }}><span style={{ display: "block", width: `${(count / r.reasons[0].count) * 100}%`, height: "12px", borderRadius: "0 4px 4px 0", backgroundColor: CRY_COLOR }} /></span>
                    <strong>{count}</strong>
                  </div>
                );
              })}
              {r.notes.map((n) => <p key={n.at} style={{ margin: "10px 0 0", fontSize: "0.88rem" }}>{formatWhen(n.at, now)}: {n.note}</p>)}
            </Card>
          )}
          {period !== "day" && r.cries.total > 0 && (
            <Card title="When crying happens" text={r.busiest ? `Most often ${BUSIEST[r.busiest]}.` : "No clear pattern in this time."}>
              <BarChart
                large
                bars={r.cryParts.map((p) => ({ key: p.name, label: p.name, value: p.count }))}
                color={CRY_COLOR}
                max={Math.max(...r.cryParts.map((p) => p.count))}
                summary={r.cryParts.map((p) => `${p.name} ${p.count}`).join(", ")}
              />
            </Card>
          )}
          <Card title="Falls" text={`${r.falls.total === 0 ? "None" : times(r.falls.total)}. ${comparedText(r.falls, compared, r.comparable)}.`}>
            {r.fallList.map((f) => (
              <Link key={f.id} href="/fall-detection" style={{ display: "flex", alignItems: "center", gap: "8px", minHeight: "44px", marginTop: "4px", fontSize: "0.9rem", color: "inherit", textDecoration: "none" }}>
                <AlertTriangle size={18} color="#C81E1E" style={{ flexShrink: 0 }} />
                <span style={{ flex: 1 }}>{dayName(f.at)}, {formatWhen(f.at, now)}{f.note && <span style={{ display: "block", color: "var(--text-secondary)" }}>{f.note}</span>}</span>
                <span style={{ fontWeight: 600, color: f.checked ? "#475569" : "#9A4006" }}>{outcomeOf("fall_detection", f.outcome)?.label ?? (f.checked ? "Checked" : "Not checked yet")}</span>
              </Link>
            ))}
          </Card>
          {r.medicine.length > 0 && <MedicineRecord key={end === now ? period : end} report={r} now={now} />}
          <Card title="About these numbers" text={`${listening(r)} False alarms and a dropped teddy are not counted as cries or falls.`} />
        </>
      )}
    </>
  );
}

export default function ReportPage() {
  const [period, setPeriod] = useState<Period>("week");
  const [back, setBack] = useState(0);
  return (
    <Screen>
      <div className="no-print"><PageHeader title="Report" backHref="/" right={<button onClick={() => window.print()} style={buttonStyle("secondary", { small: true })}><Printer size={18} /> Save as PDF</button>} /></div>
      <div className="no-print">
        <Segmented label="Period" value={period} onChange={(p) => { setPeriod(p); setBack(0); }} options={(Object.keys(PERIODS) as Period[]).map((id) => ({ id, name: PERIODS[id].name }))} />
      </div>
      <Contained fallback={<EmptyState>The report isn&apos;t available right now. Try again in a few minutes.</EmptyState>}><Report period={period} back={back} onBack={setBack} /></Contained>
    </Screen>
  );
}
