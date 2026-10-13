"use client";

import React from "react";
import Link from "next/link";
import { Activity, ChevronRight, Globe, Hand, Info, QrCode } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { PageHeader, Screen, buttonStyle, cardStyle, colors } from "@/components/ui";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
  { code: "ml", label: "മലയാളം" },
] as const;

function LinkRow({ href, icon, title, subtitle }: { href: string; icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <Link href={href} style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", color: "inherit" }}>
      <div style={{ width: "40px", height: "40px", borderRadius: "12px", backgroundColor: colors.primarySoft, color: colors.primary, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: "var(--text-main)" }}>{title}</div>
        <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{subtitle}</div>
      </div>
      <ChevronRight size={20} color={colors.muted} />
    </Link>
  );
}

export default function SettingsPage() {
  const { t, language, setLanguage } = useLanguage();

  return (
    <Screen>
      <PageHeader title={t("nav.settings")} backHref="/" />

      <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "12px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontWeight: 600 }}>
          <Globe size={20} color={colors.primary} /> Language
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
          {LANGUAGES.map((l) => (
            <button key={l.code} onClick={() => setLanguage(l.code)} style={buttonStyle(language === l.code ? "primary" : "secondary", { small: true })}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <LinkRow href="/teddy-qr" icon={<QrCode size={20} />} title="Child & emergency contacts" subtitle="Used for the Teddy QR and alert calls" />
      <LinkRow href="/teddy-sign/signs" icon={<Hand size={20} />} title="Teddy's signs" subtitle="Add and teach the signs the teddy reads" />
      <LinkRow href="/status" icon={<Activity size={20} />} title="System status" subtitle="Check the teddy, speaker and cloud connection" />

      <div style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px" }}>
        <Info size={20} color={colors.muted} />
        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>Upsaathi · version 0.2.0</div>
      </div>
    </Screen>
  );
}
