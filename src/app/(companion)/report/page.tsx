"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { BarChart, CRY_COLOR } from "@/components/BarChart";
import { useWeekReport } from "@/hooks/useWeekReport";
import { formatWhen, useNow } from "@/utils/alertDisplay";
import { comparedText, dayName, type WeekReport } from "@/utils/weekReport";
import { Contained, EmptyState, PageHeader, Screen, cardStyle } from "@/components/ui";

const BUSIEST = { Night: "at night, midnight to 6 AM", Morning: "in the morning, 6 AM to noon", Afternoon: "in the afternoon, noon to 6 PM", Evening: "in the evening, 6 PM to midnight" };

function Card({ title, text, children }: { title: string; text?: string; children?: React.ReactNode }) {
  return (
    <section style={cardStyle}>
      <h2 style={{ margin: 0, fontSize: "1rem" }}>{title}</h2>
      {text && <p style={{ margin: "2px 0 0", fontSize: "0.85rem" }}>{text}</p>}
      {children}
    </section>
  );
}

function listening(r: WeekReport) {
  if (r.trackedFrom === null) return "Not recorded yet. This starts when the teddy next connects.";
  const from = r.fullyTracked ? "" : ` Recorded since ${new Date(r.trackedFrom).toLocaleDateString([], { day: "numeric", month: "short" })}.`;
  if (r.offlineDays.length === 0) return `Connected the whole time.${from}`;
  return `Offline for some or all of ${r.offlineDays.map((d) => dayName(d, "long")).join(", ")}. Cries and falls then may be missing.${from}`;
}

function Report() {
  const now = useNow(60_000);
  const r = useWeekReport(now);
  if (!r) return <EmptyState>Loading…</EmptyState>;
  const days = r.days.map((d, i) => ({ key: d, label: dayName(d), value: r.cries.perDay[i] }));
  return (
    <>
      <Card title="Cries each day" text={`${r.cries.total} in the last 7 days. ${comparedText(r.cries)}.`}>
        <BarChart large bars={days} color={CRY_COLOR} max={Math.max(...r.cries.perDay)} summary={days.map((d) => `${d.label} ${d.value}`).join(", ")} />
      </Card>
      {r.cries.total > 0 && (
        <Card title="When crying happens" text={r.busiest ? `Most often ${BUSIEST[r.busiest]}.` : "No clear pattern this week."}>
          <BarChart
            large
            bars={r.cryParts.map((p) => ({ key: p.name, label: p.name, value: p.count }))}
            color={CRY_COLOR}
            max={Math.max(...r.cryParts.map((p) => p.count))}
            summary={r.cryParts.map((p) => `${p.name} ${p.count}`).join(", ")}
          />
        </Card>
      )}
      <Card title="Falls" text={`${r.falls.total} in the last 7 days. ${comparedText(r.falls)}.`}>
        {r.fallList.map((f) => (
          <Link key={f.id} href="/fall-detection" style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "12px", fontSize: "0.9rem", color: "inherit", textDecoration: "none" }}>
            <AlertTriangle size={18} color="#DC2626" style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{dayName(f.at)}, {formatWhen(f.at, now)}</span>
            <span style={{ fontWeight: 600, color: f.checked ? "var(--text-secondary)" : "#B45309" }}>{f.checked ? "Checked" : "Not checked yet"}</span>
          </Link>
        ))}
      </Card>
      <Card title="Was the teddy listening?" text={listening(r)} />
    </>
  );
}

export default function ReportPage() {
  return (
    <Screen>
      <PageHeader title="Weekly report" backHref="/" />
      <Contained fallback={<EmptyState>The report isn&apos;t available right now. Try again in a few minutes.</EmptyState>}><Report /></Contained>
    </Screen>
  );
}
