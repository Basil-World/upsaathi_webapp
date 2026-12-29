"use client";

import { useEffect } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { cardStyle, colors } from "@/components/ui";
import { t, useLanguage } from "@/i18n";
import { INTRO, OPEN_APP, PARTS } from "@/i18n/privacy";

export default function PrivacyPage() {
  const language = useLanguage();
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return (
    <div style={{ padding: "24px 20px 48px", display: "flex", flexDirection: "column", gap: "16px" }}>
      <LanguageSwitch />
      {/* A plain link: the app has its own layout, so this has to load it afresh */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" style={{ alignSelf: "flex-start", padding: "10px 0", color: colors.primary, fontWeight: 600 }}>{OPEN_APP[language]}</a>
      <h1 style={{ fontSize: "1.7rem", fontWeight: 800, lineHeight: 1.25 }}>{t("How we handle your data")}</h1>
      <p>{INTRO[language]}</p>
      {PARTS.map((part) => (
        <section key={part.title.en} style={cardStyle}>
          <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>{part.title[language]}</h2>
          <ul style={{ paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "6px" }}>{part.points.map((point) => <li key={point.en}>{point[language]}</li>)}</ul>
        </section>
      ))}
    </div>
  );
}
