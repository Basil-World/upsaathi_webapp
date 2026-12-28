"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useQuery } from "convex/react";
import { AlertTriangle, Bell, BookOpen, ChevronDown, ChevronRight, Cpu, Gamepad2, Hand, MapPin, Radio } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { formatWhen, isActiveAlert, useNow } from "@/utils/alertDisplay";
import { locationStatus } from "@/utils/locationDisplay";
import { findTeddy, teddyStatus } from "@/utils/teddyStatus";
import { BrandWave, Contained, cardStyle, colors } from "@/components/ui";

const ONLINE_MS = 30_000;

function FeatureCard(props: {
  href: string;
  title: string;
  status: string;
  color: string;
  icon: React.ReactNode;
  alarm?: boolean;
}) {
  return (
    <Link href={props.href} style={{ textDecoration: "none", color: "inherit" }}>
      <div
        style={{
          ...cardStyle,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
          backgroundColor: props.alarm ? colors.danger : "var(--card-bg)",
          color: props.alarm ? "#fff" : "inherit",
          boxShadow: "0 6px 20px rgba(0,0,0,0.06)",
        }}
      >
        <div style={{ width: "52px", height: "52px", borderRadius: "50%", backgroundColor: props.alarm ? "rgba(255,255,255,0.2)" : props.color, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {props.icon}
        </div>
        <div>
          <div style={{ fontWeight: 800, fontSize: "1rem" }}>{props.title}</div>
          <div style={{ fontSize: "0.8rem", marginTop: "2px", color: props.alarm ? "#FEE2E2" : "var(--text-secondary)" }}>{props.status}</div>
        </div>
      </div>
    </Link>
  );
}

function ComingSoonCard({ title, text, icon }: { title: string; text: string; icon: React.ReactNode }) {
  return (
    <div
      aria-disabled="true"
      style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "10px", backgroundColor: "#F8FAFC", border: `1px dashed ${colors.border}`, boxShadow: "none", color: colors.muted }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ width: "40px", height: "40px", borderRadius: "50%", backgroundColor: "#E2E8F0", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {icon}
        </div>
        <span style={{ fontSize: "0.65rem", fontWeight: 700, padding: "3px 8px", borderRadius: "999px", backgroundColor: colors.primarySoft, color: colors.primary }}>
          SOON
        </span>
      </div>
      <div>
        <div style={{ fontWeight: 700, color: "var(--text-main)", opacity: 0.7 }}>{title}</div>
        <div style={{ fontSize: "0.75rem", marginTop: "2px" }}>{text}</div>
      </div>
    </div>
  );
}

function LocationText({ now }: { now: number }) {
  return locationStatus(useQuery(api.location.getLatest), now).text;
}

export default function Home() {
  const now = useNow(10_000);
  const [showSoon, setShowSoon] = useState(false);
  const alerts = useQuery(api.alerts.getAlerts);
  const reminders = useQuery(api.reminders.getReminders, {});
  const captures = useQuery(api.signCamera.recentCaptures);
  const system = useQuery(api.health.getSystemStatus);

  const activeCry = alerts?.find((a) => a.type === "cry_detection" && isActiveAlert(a, now));
  const activeFall = alerts?.find((a) => a.type === "fall_detection" && isActiveAlert(a, now));
  const lastCry = alerts?.find((a) => a.type === "cry_detection");
  const lastFall = alerts?.find((a) => a.type === "fall_detection");

  const nextReminder = reminders
    ?.filter((r) => r.isActive && r.fireAt !== undefined && r.fireAt > now)
    .sort((a, b) => (a.fireAt ?? 0) - (b.fireAt ?? 0))[0];
  const lastReading = captures?.find((c) => !c.teachSignId && (c.status === "done" || c.status === "failed"));

  const devices = system?.devices ?? [];
  const teddy = teddyStatus(system?.devices, now).status;
  const speakerOn = teddy === "online";
  // Never claim to be listening while the teddy can't detect anything
  const sensorStatus = (working: string, last?: { timestamp: number }) =>
    teddy === "checking"
      ? "Checking…"
      : teddy !== "online"
        ? `Not monitoring · teddy ${findTeddy(devices) ? "offline" : "not connected"}`
        : last
          ? `Last: ${formatWhen(last.timestamp, now)}`
          : working;
  const cameraOn = devices.some((d) => d.source === "camera-trigger" && now - d.lastSeen < ONLINE_MS);
  const allOn = speakerOn && cameraOn;

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#FAFAFA" }}>
      <BrandWave />
      <header style={{ position: "relative", zIndex: 1, padding: "120px 24px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Image src="/logo.png" alt="" width={32} height={32} />
          <p style={{ margin: 0, fontWeight: 900, color: "#213592", fontSize: "1.1rem", letterSpacing: "0.5px" }}>Upsaathi</p>
        </div>
        <h1 style={{ margin: "4px 0 0", fontSize: "2rem", fontWeight: 800, lineHeight: 1.15, color: "#111" }}>Teddy companion</h1>
      </header>

      <section style={{ position: "relative", zIndex: 1, padding: "0 20px 120px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <FeatureCard
            href="/cry-detection"
            title="Cry detection"
            color="#F97316"
            icon={<Radio size={24} />}
            alarm={Boolean(activeCry)}
            status={activeCry ? "Crying now — tap to respond" : sensorStatus("Listening", lastCry)}
          />
          <FeatureCard
            href="/fall-detection"
            title="Fall detection"
            color="#EF4444"
            icon={<AlertTriangle size={24} />}
            alarm={Boolean(activeFall)}
            status={activeFall ? "Fall detected — tap to respond" : sensorStatus("Watching", lastFall)}
          />
          <FeatureCard
            href="/reminders"
            title="Reminders"
            color="#10B981"
            icon={<Bell size={24} />}
            status={nextReminder ? `Next: ${nextReminder.title} at ${nextReminder.time}` : "None coming up"}
          />
          <FeatureCard
            href="/teddy-sign"
            title="Sign to speech"
            color="#4F46E5"
            icon={<Hand size={24} />}
            status={lastReading?.sign ? `Last: “${lastReading.sign}”` : "Read a sign with the teddy camera"}
          />
        </div>

        <Link href="/location" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", color: "inherit" }}>
          <div style={{ width: "44px", height: "44px", borderRadius: "12px", backgroundColor: colors.primarySoft, color: colors.primary, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <MapPin size={22} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>Teddy location</div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}><Contained fallback="Not available right now"><LocationText now={now} /></Contained></div>
          </div>
          <ChevronRight size={20} color={colors.muted} />
        </Link>

        <Link href="/devices" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", color: "inherit" }}>
          <div style={{ width: "44px", height: "44px", borderRadius: "12px", backgroundColor: allOn ? colors.successSoft : colors.warningSoft, color: allOn ? colors.success : "#B45309", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Cpu size={22} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700 }}>Devices</div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
              {system === undefined
                ? "Checking…"
                : `Speaker ${speakerOn ? "online" : "offline"} · Camera ${cameraOn ? "online" : "offline"}`}
            </div>
          </div>
          <ChevronRight size={20} color={colors.muted} />
        </Link>

        <button
          onClick={() => setShowSoon((v) => !v)}
          aria-expanded={showSoon}
          style={{
            display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
            marginTop: "4px", padding: "10px 4px", background: "none", border: "none", cursor: "pointer",
            fontFamily: "inherit", fontSize: "0.85rem", fontWeight: 700, color: "var(--text-secondary)",
            textTransform: "uppercase", letterSpacing: "0.5px",
          }}
        >
          Coming soon
          <ChevronDown size={20} style={{ transform: showSoon ? "rotate(180deg)" : "none", transition: "transform 0.2s ease" }} />
        </button>
        {showSoon && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <ComingSoonCard title="Speech game" text="Fun word practice with the teddy" icon={<Gamepad2 size={22} />} />
            <ComingSoonCard title="Daily journal" text="Routines and daily notes" icon={<BookOpen size={22} />} />
          </div>
        )}
      </section>
    </div>
  );
}
