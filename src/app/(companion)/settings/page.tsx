"use client";

import React from "react";
import { useLanguage } from "@/context/LanguageContext";
import { Globe, Bell, Shield, Info, ChevronRight } from "lucide-react";
import Link from "next/link";

export default function SettingsPage() {
  const { t, language, setLanguage } = useLanguage();

  return (
    <div style={{ position: "relative", minHeight: "100vh", backgroundColor: "#FAFAFA", paddingBottom: "100px" }}>
      {/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      <header style={{ position: "relative", zIndex: 1, padding: "110px 24px 20px 24px" }}>
        <h1 style={{ margin: 0, fontSize: "1.8rem", fontWeight: 800, color: "#111" }}>{t('nav.settings') || "Settings"}</h1>
        <p style={{ margin: "4px 0 0", fontSize: "0.85rem", color: "#555" }}>
          Manage your app preferences and configurations.
        </p>
      </header>

      <section style={{ position: "relative", zIndex: 1, padding: "0 24px", display: "flex", flexDirection: "column", gap: "12px" }}>
        {/* Language Settings */}
        <div className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
            <Globe size={20} color="var(--primary-color)" />
            <h3 style={{ margin: 0, fontSize: "1rem" }}>Language Preference</h3>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "8px" }}>
            <button
              onClick={() => setLanguage("en")}
              className={language === "en" ? "btn btn-primary" : "btn btn-secondary"}
              style={{ padding: "8px", fontSize: "0.85rem" }}
            >
              English
            </button>
            <button
              onClick={() => setLanguage("hi")}
              className={language === "hi" ? "btn btn-primary" : "btn btn-secondary"}
              style={{ padding: "8px", fontSize: "0.85rem" }}
            >
              हिंदी
            </button>
            <button
              onClick={() => setLanguage("ml")}
              className={language === "ml" ? "btn btn-primary" : "btn btn-secondary"}
              style={{ padding: "8px", fontSize: "0.85rem" }}
            >
              മലയാളം
            </button>
          </div>
        </div>

        {/* Notifications & Reminders Link */}
        <Link href="/reminders" style={{ textDecoration: "none", color: "inherit" }}>
          <div className="card" style={{ padding: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Bell size={20} color="#F59E0B" />
              <div>
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Notification Reminders</h3>
                <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--text-muted)" }}>Manage voice alerts & schedules</p>
              </div>
            </div>
            <ChevronRight size={20} color="var(--text-muted)" />
          </div>
        </Link>

        {/* Cry Detector Settings Link */}
        <Link href="/cry-detection" style={{ textDecoration: "none", color: "inherit" }}>
          <div className="card" style={{ padding: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <Shield size={20} color="#10B981" />
              <div>
                <h3 style={{ margin: 0, fontSize: "1rem" }}>Cry Detection Auto-Soothe</h3>
                <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--text-muted)" }}>Sensitivity & lullaby settings</p>
              </div>
            </div>
            <ChevronRight size={20} color="var(--text-muted)" />
          </div>
        </Link>

        {/* About App */}
        <div className="card" style={{ padding: "16px", marginTop: "8px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
            <Info size={20} color="#64748B" />
            <h3 style={{ margin: 0, fontSize: "1rem" }}>About Upsaathi</h3>
          </div>
          <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Version 0.1.0<br/>
            A modern companion app designed to support caregivers with intuitive, accessible, and powerful tools.
          </p>
        </div>
      </section>
    </div>
  );
}
