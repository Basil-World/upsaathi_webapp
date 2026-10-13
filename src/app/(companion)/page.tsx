"use client";

import React from "react";
import Link from "next/link";
import { Bell, BookPlus, Gamepad2, MoreHorizontal, QrCode, Settings } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useSafetyProfile } from "@/hooks/useSafetyProfile";
import { BrandWave, HubTile, roundIconButton } from "@/components/ui";

export default function Home() {
  const { t } = useLanguage();
  const profile = useSafetyProfile();
  const firstName = (profile.nickname || profile.childName).trim().split(/\s+/)[0];

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#FAFAFA", display: "flex", flexDirection: "column" }}>
      <BrandWave />

      <header style={{ position: "relative", zIndex: 1, padding: "130px 24px 16px" }}>
        <Link href="/settings" aria-label="Settings" style={{ ...roundIconButton, position: "absolute", top: "20px", right: "20px", backgroundColor: "rgba(255,255,255,0.9)", border: "none" }}>
          <Settings size={20} />
        </Link>
        <p style={{ margin: 0, fontWeight: 900, color: "#EF4444", fontSize: "1.1rem", letterSpacing: "0.5px" }}>Upsaathi</p>
        <h1 style={{ margin: "5px 0 0", fontSize: "2.3rem", fontWeight: 800, lineHeight: 1.15, color: "#111" }}>
          {t("home.greeting")}
          {firstName ? <><br />{firstName}</> : "!"}
        </h1>
      </header>

      <section style={{ position: "relative", zIndex: 1, padding: "0 24px 120px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <HubTile href="/teddy-qr" label={t("home.teddyQr")} color="#EF4444" icon={<QrCode size={24} />} />
        <HubTile href="/speech-therapy" label={t("home.speechGame")} color="#FACC15" icon={<Gamepad2 size={24} />} />
        <HubTile href="/journal" label={t("home.dailyJournal")} color="#8B5CF6" icon={<BookPlus size={24} />} />
        <HubTile href="/reminders" label={t("home.reminders")} color="#10B981" icon={<Bell size={24} />} />
        <div style={{ gridColumn: "1 / -1" }}>
          <HubTile href="/additionals" label={t("home.additionals")} color="#6B7280" icon={<MoreHorizontal size={24} />} />
        </div>
      </section>
    </div>
  );
}
