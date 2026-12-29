"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, Cpu, Hand, MapPin, Phone, Radio, UserPlus, WifiOff } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { BarChart, CRY_COLOR, FALL_COLOR } from "@/components/BarChart";
import { OutcomeSheet } from "@/components/OutcomeSheet";
import { PlayList } from "@/components/PlayList";
import { SetupGuide } from "@/components/SetupGuide";
import { TopIcons } from "@/components/TopIcons";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { useWeekReport } from "@/hooks/useWeekReport";
import { alertRoute, clearsText, formatAgo, formatWhen, isActiveAlert, lastSeenAt, useNow, waitingCount } from "@/utils/alertDisplay";
import { telHref } from "@/utils/emergencyContact";
import { locationStatus } from "@/utils/locationDisplay";
import { clock } from "@/utils/reminderList";
import { teddyStatus } from "@/utils/teddyStatus";
import { comparedText, dayLabel, dayName } from "@/utils/weekReport";
import { Contained, buttonStyle, cardStyle, colors, glassShadow } from "@/components/ui";
import { currentLanguage, t, translate } from "@/i18n";

const CAMERA_ONLINE_MS = 30_000;

function greeting() {
  const hour = new Date().getHours();
  return t(hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening");
}

/** A cry or fall happening now. It can only be cleared by saying the child was checked. */
function AlarmCard({ alert, waiting, now, onChecked }: { alert: Doc<"alerts">; waiting: number; now: number; onChecked: (alert: Doc<"alerts">) => void }) {
  const resolveAllOfType = useMutation(api.alerts.resolveAllOfType);
  const contact = useEmergencyContact();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const fall = alert.type === "fall_detection";
  const Icon = fall ? AlertTriangle : Radio;
  const checked = async () => {
    setState("saving");
    try {
      await resolveAllOfType({ type: alert.type });
      setState("idle");
      onChecked(alert);
    } catch {
      setState("failed");
    }
  };
  const small = { ...buttonStyle("danger", { full: true }), padding: "12px 10px", fontSize: "0.95rem" };
  return (
    <div role="alert" style={{ borderRadius: "28px", padding: "18px", boxShadow: "0 16px 34px -16px rgba(200,30,30,0.7), inset 0 1px 0 rgba(255,255,255,0.3)", backgroundColor: colors.danger, color: "#fff" }}>
      <Link href={alertRoute(alert.type)} style={{ display: "flex", alignItems: "center", gap: "12px", color: "inherit", textDecoration: "none" }}>
        <Icon size={30} style={{ flexShrink: 0, animation: "pulse 1s infinite" }} />
        <span style={{ flex: 1 }}>
          <span style={{ display: "block", fontSize: "1.2rem", fontWeight: 800 }}>{fall ? t("Fall detected") : t("Crying now")}</span>
          <span style={{ fontSize: "0.85rem" }}>{t("{when} · latest {ago}", { when: formatWhen(alert.timestamp, now), ago: formatAgo(lastSeenAt(alert), now) })}</span>
        </span>
        <ChevronRight size={20} />
      </Link>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px", marginTop: "14px" }}>
        <button onClick={() => void checked()} disabled={state === "saving"} style={{ ...small, backgroundColor: "#fff", color: "#B91C1C" }}>
          <CheckCircle2 size={18} /> {state === "saving" ? t("Saving…") : waiting > 1 ? t("I've checked all {waiting}", { waiting }) : t("I've checked")}
        </button>
        <Link href={contact.phone ? telHref(contact.phone) : "/profile#contact"} style={{ ...small, border: "2px solid #fff", minWidth: 0 }}>
          {contact.phone ? <Phone size={18} style={{ flexShrink: 0 }} /> : <UserPlus size={18} style={{ flexShrink: 0 }} />}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{contact.phone ? contact.name ? t("Call {name}", { name: contact.name }) : t("Call contact") : t("Add contact")}</span>
        </Link>
      </div>
      {waiting > 1 && <div style={{ marginTop: "10px", fontSize: "0.85rem" }}>{clearsText(waiting, alert.type)}</div>}
      {state === "failed" && <div style={{ marginTop: "10px", fontSize: "0.85rem" }}>{t("That didn't save. Check your connection and try again.")}</div>}
    </div>
  );
}

function StatusCard({ href, icon, title, text, bg, color }: { href: string; icon: React.ReactNode; title: string; text: string; bg: string; color: string }) {
  return (
    <Link href={href} style={{ display: "flex", alignItems: "center", gap: "12px", borderRadius: "28px", padding: "16px 18px", backgroundColor: bg, boxShadow: glassShadow, color, textDecoration: "none" }}>
      <span style={{ display: "flex", flexShrink: 0 }}>{icon}</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontWeight: 700 }}>{title}</span>
        <span style={{ fontSize: "0.85rem" }}>{text}</span>
      </span>
      <ChevronRight size={20} />
    </Link>
  );
}

function SectionTitle({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", margin: "10px 2px -2px" }}>
      <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{title}</h2>
      {href && <Link href={href} style={{ fontSize: "0.85rem", fontWeight: 600, color: colors.primary, textDecoration: "none", padding: "13px 0", margin: "-13px 0" }}>{link}</Link>}
    </div>
  );
}

function WeekCards({ now }: { now: number }) {
  const r = useWeekReport(now);
  // The same scale for both, so one fall never looks as big as many cries
  const max = r ? Math.max(4, ...r.cries.perDay, ...r.falls.perDay) : 0;
  const tiles = [
    { name: t("Cries"), href: "/cry-detection", icon: <Radio size={16} color={CRY_COLOR} />, color: CRY_COLOR, counts: r?.cries },
    { name: t("Falls"), href: "/fall-detection", icon: <AlertTriangle size={16} color={FALL_COLOR} />, color: FALL_COLOR, counts: r?.falls },
  ];
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px" }}>
        {tiles.map(({ name, href, icon, color, counts }) => (
          <Link key={name} href={href} style={{ ...cardStyle, padding: "14px", minHeight: "176px", color: "inherit", textDecoration: "none" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem", fontWeight: 600, color: "#475569" }}>{icon} {name}</div>
            <div style={{ fontSize: "1.9rem", fontWeight: 800, lineHeight: 1.2 }}>{counts ? counts.total : "–"}</div>
            <div style={{ fontSize: "0.82rem", color: "#475569", minHeight: "2.4em", lineHeight: 1.2 }}>{counts ? comparedText(counts, undefined, r?.comparable) : t("Loading…")}</div>
            {r && counts && (
              <BarChart
                bars={r.days.map((d, i) => ({ key: d, label: currentLanguage() === "ml" && i % 2 ? "" : dayLabel(d, "narrow"), value: counts.perDay[i] }))}
                color={color}
                max={max}
                summary={`${t("{name} per day", { name })}: ${r.days.map((d, i) => `${dayName(d)} ${counts.perDay[i]}`).join(", ")}`}
              />
            )}
          </Link>
        ))}
      </div>
      {r && r.offlineDays.length > 0 && (
        <p style={{ margin: "0 2px", fontSize: "0.82rem" }}>{t("The teddy was offline for part of {days}, so some may be missing.", { days: r.offlineDays.map((d) => dayName(d)).join(", ") })}</p>
      )}
    </>
  );
}

function LinkCard({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: React.ReactNode }) {
  return (
    <Link href={href} style={{ ...cardStyle, padding: "12px", display: "flex", alignItems: "center", gap: "10px", color: "inherit", textDecoration: "none", minWidth: 0 }}>
      <span style={{ display: "flex", color: colors.primary, flexShrink: 0 }}>{icon}</span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: "block", fontWeight: 600, fontSize: "0.9rem" }}>{title}</span>
        <span style={{ display: "block", fontSize: "0.82rem", lineHeight: 1.3, color: "var(--text-secondary)" }}>{text}</span>
      </span>
    </Link>
  );
}

function LocationText({ now }: { now: number }) {
  return locationStatus(useQuery(api.location.getLatest), now).text;
}

export default function Home() {
  const now = useNow(10_000);
  // The page is built ahead of time, when the caregiver's time of day isn't known
  const hello = useSyncExternalStore(() => () => {}, greeting, () => t("Hello"));
  const [asking, setAsking] = useState<Doc<"alerts"> | null>(null); // "What happened?"
  const closeSheet = useCallback(() => setAsking(null), []);
  const alerts = useQuery(api.alerts.getAlerts);
  const reminders = useQuery(api.reminders.getReminders, {});
  const captures = useQuery(api.signCamera.recentCaptures);
  const system = useQuery(api.health.getSystemStatus);

  const detections = alerts?.filter((a) => a.type !== "reminder");
  const alarms = ["fall_detection", "cry_detection"].flatMap((type) => detections?.find((a) => a.type === type && isActiveAlert(a, now)) ?? []);
  const unchecked = detections?.length ?? 0;
  const teddy = teddyStatus(system?.devices, now);
  const cameraOn = system?.devices.some((d) => d.source === "camera-trigger" && now - d.lastSeen < CAMERA_ONLINE_MS);

  const nextReminder = reminders
    ?.filter((r) => r.isActive && r.fireAt !== undefined && r.fireAt > now)
    .sort((a, b) => (a.fireAt ?? 0) - (b.fireAt ?? 0))[0];
  const lastReading = captures?.find((c) => !c.teachSignId && (c.status === "done" || c.status === "failed"));

  return (
    <div style={{ position: "relative", minHeight: "100dvh", }}>
      <header style={{ padding: "18px 20px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Image src="/logo.png" alt="" width={36} height={36} />
          <p style={{ flex: 1, margin: 0, fontSize: "1.1rem", fontWeight: 800, color: "#213592" }}>Upsaathi</p>
          <TopIcons />
        </div>
        <h1 style={{ margin: "22px 0 0", fontSize: "1.9rem", fontWeight: 700, lineHeight: 1.15 }}>{hello}</h1>
      </header>

      <section style={{ position: "relative", zIndex: 1, padding: "0 20px 130px", display: "flex", flexDirection: "column", gap: "12px" }}>
        {alarms.map((a) => <AlarmCard key={a._id} alert={a} waiting={waitingCount(alerts, a.type)} now={now} onChecked={setAsking} />)}
        {/* Never "all calm" while the teddy can't hear anything, or while something waits to be checked */}
        {teddy.status === "offline" || teddy.status === "never" ? (
          <StatusCard href="/devices" icon={<WifiOff size={26} />} title={t("Not monitoring")} bg="#FEE2E2" color="#991B1B"
            text={teddy.lastSeen ? t("Teddy offline, last seen {ago}. No alerts until it reconnects.", { ago: formatAgo(teddy.lastSeen, now) }) : t("The teddy has never connected.")} />
        ) : alarms.length > 0 ? null : alerts === undefined || teddy.status === "checking" ? (
          <StatusCard href="/devices" icon={<Cpu size={26} />} title={t("Checking the teddy…")} text={t("One moment")} bg="#F1F5F9" color="#475569" />
        ) : unchecked > 0 ? null : (
          <StatusCard href="/devices" icon={<CheckCircle2 size={26} />} title={t("All calm")} text={t("The teddy is listening")} bg="#DCFCE7" color="#14532D" />
        )}
        {alarms.length === 0 && unchecked > 0 && (
          <StatusCard href="/alerts" icon={<AlertTriangle size={26} />} title={unchecked >= 50 ? t("50 or more not checked yet") : t("{unchecked} not checked yet", { unchecked })} text={t("Earlier cries or falls")} bg="#FEF3C7" color="#78350F" />
        )}

        <Contained fallback={null}><SetupGuide /></Contained>

        <SectionTitle title={t("Last 7 days")} href="/report" link={t("See report")} />
        <Contained fallback={<div style={{ ...cardStyle, fontSize: "0.9rem", color: "var(--text-secondary)" }}>{t("The charts aren't available right now.")}</div>}><WeekCards now={now} /></Contained>

        <SectionTitle title={t("Play and learn")} />
        <PlayList />

        <SectionTitle title={t("Teddy")} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "10px" }}>
          <LinkCard href="/reminders" icon={<Clock size={22} />} title={t("Reminders")} text={nextReminder ? t("Next: {title} at {time}", { title: nextReminder.title, time: nextReminder.fireAt ? clock(nextReminder.fireAt) : nextReminder.time }) : t("None coming up")} />
          <LinkCard href="/teddy-sign" icon={<Hand size={22} />} title={t("Sign to speech")} text={lastReading?.sign ? t("Last: “{sign}”", { sign: translate(lastReading.sign) }) : t("Read a sign")} />
          <LinkCard href="/location" icon={<MapPin size={22} />} title={t("Location")} text={<Contained fallback={t("Not available right now")}><LocationText now={now} /></Contained>} />
          <LinkCard href="/devices" icon={<Cpu size={22} />} title={t("Devices")} text={system === undefined ? t("Checking…") : t(teddy.status === "online" ? (cameraOn ? "Teddy on, camera on" : "Teddy on, camera off") : cameraOn ? "Teddy off, camera on" : "Teddy off, camera off")} />
        </div>
      </section>
      {asking && <OutcomeSheet key={asking._id} alert={asking} now={now} onClose={closeSheet} />}
    </div>
  );
}
