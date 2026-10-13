"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";

// Shared look for every app page: light background, white rounded cards, indigo
// primary actions, and the same header (round back button + bold title).

export const colors = {
  primary: "#4F46E5",
  primarySoft: "#EEF2FF",
  danger: "#DC2626",
  dangerSoft: "#FEF2F2",
  success: "#16A34A",
  successSoft: "#F0FDF4",
  warning: "#F59E0B",
  warningSoft: "#FFFBEB",
  muted: "#64748B",
  border: "#E2E8F0",
};

export const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--card-bg)",
  borderRadius: "20px",
  padding: "16px",
  boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
};

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px",
  borderRadius: "12px",
  border: `1px solid ${colors.border}`,
  fontSize: "1rem",
  fontFamily: "inherit",
  backgroundColor: "#fff",
  color: "var(--text-main)",
};

type ButtonVariant = "primary" | "secondary" | "danger" | "success";

export function buttonStyle(variant: ButtonVariant = "primary", opts: { small?: boolean; full?: boolean } = {}) {
  const palette: Record<ButtonVariant, [string, string]> = {
    primary: [colors.primary, "#fff"],
    secondary: ["#F1F5F9", "var(--text-main)"],
    danger: [colors.danger, "#fff"],
    success: [colors.success, "#fff"],
  };
  const [bg, fg] = palette[variant];
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: opts.small ? "8px 12px" : "14px 18px",
    borderRadius: opts.small ? "12px" : "16px",
    border: "none",
    backgroundColor: bg,
    color: fg,
    fontSize: opts.small ? "0.85rem" : "1rem",
    fontWeight: 600,
    fontFamily: "inherit",
    cursor: "pointer",
    textDecoration: "none",
    width: opts.full ? "100%" : undefined,
  } satisfies React.CSSProperties;
}

export const roundIconButton: React.CSSProperties = {
  width: "40px",
  height: "40px",
  borderRadius: "50%",
  backgroundColor: "#fff",
  border: `1px solid ${colors.border}`,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "var(--text-main)",
  cursor: "pointer",
  flexShrink: 0,
  textDecoration: "none",
};

/** Page wrapper: padding, light background, room for the bottom navigation. */
export function Screen({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        minHeight: "100dvh",
        backgroundColor: "var(--bg-main)",
        padding: "20px 20px 120px",
        display: "flex",
        flexDirection: "column",
        gap: "16px",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Round back button + title. Without backHref the button goes back in history. */
export function PageHeader({ title, backHref, right }: { title: string; backHref?: string; right?: React.ReactNode }) {
  const router = useRouter();
  const icon = <ChevronLeft size={22} />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", paddingTop: "8px" }}>
      {backHref ? (
        <Link href={backHref} aria-label="Back" style={roundIconButton}>{icon}</Link>
      ) : (
        <button onClick={() => router.back()} aria-label="Back" style={roundIconButton}>{icon}</button>
      )}
      <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, color: "var(--text-main)", flex: 1, minWidth: 0 }}>
        {title}
      </h1>
      {right}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ ...cardStyle, textAlign: "center", color: "var(--text-secondary)", fontSize: "0.95rem", padding: "28px 16px" }}>
      {children}
    </div>
  );
}

/** Coloured icon tile used on the hub pages (Home, More). */
export function HubTile({ href, label, color, icon }: { href: string; label: string; color: string; icon: React.ReactNode }) {
  return (
    <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
      <div
        style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "14px",
          backgroundColor: "var(--card-bg)", borderRadius: "20px", padding: "20px 10px", height: "100%",
          boxShadow: "0 6px 20px rgba(0,0,0,0.06)",
        }}
      >
        <div style={{ width: "64px", height: "64px", borderRadius: "50%", backgroundColor: color, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {icon}
        </div>
        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px", textAlign: "center" }}>
          {label}
        </span>
      </div>
    </Link>
  );
}

/** The red/yellow/blue brand wave shown at the top of the hub pages. */
export function BrandWave() {
  return (
    <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }} aria-hidden>
      <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
        <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
        <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
        <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
      </svg>
    </div>
  );
}
