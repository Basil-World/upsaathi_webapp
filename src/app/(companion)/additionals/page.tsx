"use client";

import React from "react";
import { Activity, Camera, Hand, Radio } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { BrandWave, HubTile, PageHeader } from "@/components/ui";

export default function AdditionalsPage() {
  const { t } = useLanguage();

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#FAFAFA" }}>
      <BrandWave />
      <div style={{ position: "relative", zIndex: 1, padding: "100px 24px 24px" }}>
        <PageHeader title={t("home.additionals")} backHref="/" />
      </div>
      <section style={{ position: "relative", zIndex: 1, padding: "0 24px 120px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
        <HubTile href="/teddy-sign" label={t("home.teddySign")} color="#4F46E5" icon={<Camera size={26} />} />
        <HubTile href="/sign" label={t("home.signToSpeech")} color="#06B6D4" icon={<Hand size={26} />} />
        <HubTile href="/cry-detection" label={t("home.cryMonitor")} color="#F97316" icon={<Radio size={28} />} />
        <HubTile href="/fall-detection" label={t("home.fallMonitor")} color="#EF4444" icon={<Activity size={28} />} />
      </section>
    </div>
  );
}
