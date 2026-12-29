"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { t } from "@/i18n";

// Shared look for every app page, after the Calicut Study Space app: a soft sky-to-mint
// background (globals.css), frosted glass cards, one blue for actions, and pill buttons.
// Pop-ups with text stay nearly solid, so they are easy to read.

export const colors = {
  primary: "#005999",
  primarySoft: "#E1F1FD",
  danger: "#C81E1E",
  dangerSoft: "#FEF2F2",
  success: "#137638",
  successSoft: "#F0FDF4",
  warning: "#F59E0B",
  warningSoft: "#FFFBEB",
  muted: "#4D5C6A",
  border: "rgba(22,50,80,0.13)",
};

export const glassShadow = "var(--glass-shadow)";
const blur = "blur(20px) saturate(1.5)";

export const cardStyle: React.CSSProperties = {
  backgroundColor: "var(--card-bg)",
  borderRadius: "28px",
  padding: "18px",
  boxShadow: glassShadow,
  backdropFilter: blur,
  WebkitBackdropFilter: blur,
};

/** For long lists: the same look without the blur, which is slow on cheaper phones. */
export const listCardStyle: React.CSSProperties = { ...cardStyle, backgroundColor: "rgba(255,255,255,0.78)", backdropFilter: undefined, WebkitBackdropFilter: undefined };

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "12px 16px",
  borderRadius: "18px",
  border: "1px solid rgba(22,50,80,0.45)",
  fontSize: "1rem",
  fontFamily: "inherit",
  backgroundColor: "rgba(255,255,255,0.85)",
  color: "var(--text-main)",
};

type ButtonVariant = "primary" | "secondary" | "danger" | "success";

export function buttonStyle(variant: ButtonVariant = "primary", opts: { small?: boolean; full?: boolean } = {}) {
  const palette: Record<ButtonVariant, [string, string]> = {
    primary: [colors.primary, "#fff"],
    secondary: ["rgba(255,255,255,0.8)", colors.primary],
    danger: [colors.danger, "#fff"],
    success: [colors.success, "#fff"],
  };
  const [bg, fg] = palette[variant];
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    minHeight: "44px", // comfortable to tap
    padding: opts.small ? "8px 14px" : "14px 18px",
    borderRadius: "999px",
    border: "none",
    backgroundColor: bg,
    backgroundImage: variant === "secondary" ? undefined : "linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0))",
    boxShadow: variant === "secondary" ? "inset 0 0 0 1px rgba(0,89,153,0.28)" : "inset 0 1px 0 rgba(255,255,255,0.25), 0 8px 18px -10px rgba(22,50,80,0.6)",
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
  width: "44px",
  height: "44px",
  borderRadius: "50%",
  backgroundColor: "rgba(255,255,255,0.75)",
  border: "none",
  boxShadow: glassShadow,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: "var(--text-main)",
  cursor: "pointer",
  flexShrink: 0,
  textDecoration: "none",
};

/** Page wrapper: padding, and room for the bottom navigation. */
export function Screen({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        minHeight: "100dvh",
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

/** Round back button + title. Without backHref the button goes back in history; pages in the bottom menu (`tab`) have none. */
export function PageHeader({ title, backHref, tab, right }: { title: string; backHref?: string; tab?: boolean; right?: React.ReactNode }) {
  const router = useRouter();
  const icon = <ChevronLeft size={22} />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "12px", paddingTop: "8px" }}>
      {tab ? null : backHref ? (
        <Link href={backHref} aria-label={t("Back")} style={roundIconButton}>{icon}</Link>
      ) : (
        <button onClick={() => router.back()} aria-label={t("Back")} style={roundIconButton}>{icon}</button>
      )}
      <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 700, color: "var(--text-main)", flex: 1, minWidth: 0 }}>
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

/** Keeps a failure in one part of a page (e.g. GPS) from taking down the rest, like the alarms. */
export class Contained extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
