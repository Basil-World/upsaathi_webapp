"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import {
  Bell,
  Hand,
  Gamepad2,
  Sparkles,
  ChevronDown,
  QrCode,
  Compass,
  Radio,
  BookPlus,
  MoreHorizontal
} from "lucide-react";

export default function Home() {
  const { t } = useLanguage();
  const [showAdditionals, setShowAdditionals] = useState(false);

  return (
    <div style={{ position: "relative", height: "100dvh", overflow: "hidden", backgroundColor: "#FAFAFA", display: "flex", flexDirection: "column" }}>
      {/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      {/* Header */}
      <header style={{ position: "relative", zIndex: 1, padding: "130px 24px 10px 24px", flexShrink: 0 }}>
        <div style={{ position: "absolute", top: "20px", right: "20px", color: "white" }}>
          {/* Logo element representing the App */}
          <div style={{ width: "36px", height: "36px", borderRadius: "50%", background: "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Sparkles size={28} color="white" strokeWidth={2.5} />
          </div>
        </div>
        <p style={{ margin: 0, fontWeight: 900, color: "#EF4444", fontSize: "1.1rem", letterSpacing: "0.5px" }}>Upsaathi</p>
        <h1 style={{ margin: "5px 0 0 0", fontSize: "2.3rem", fontWeight: 800, lineHeight: 1.15, color: "#111111" }}>
          {t('home.greeting')} <br /> {t('home.name')}
        </h1>
      </header>

      {/* Main Grid */}
      <section style={{ position: "relative", zIndex: 1, padding: "0 24px 110px 24px", flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", flex: 1, minHeight: 0 }}>
          
          {/* GPS Fencing Card */}
          <Link href="/gps-fencing" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#3B82F6", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Compass size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.gpsFencing')}</span>
            </div>
          </Link>

          {/* Teddy Belly QR Badge Card */}
          <Link href="/teddy-qr" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#EF4444", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <QrCode size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.teddyQr')}</span>
            </div>
          </Link>

          {/* Speech Therapy Game Card */}
          <Link href="/speech-therapy" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#FACC15", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Gamepad2 size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.speechGame')}</span>
            </div>
          </Link>

          {/* Daily Journal Card */}
          <Link href="/journal" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#8B5CF6", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <BookPlus size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.dailyJournal')}</span>
            </div>
          </Link>

          {/* Set Reminder Card */}
          <Link href="/reminders" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#10B981", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Bell size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.reminders')}</span>
            </div>
          </Link>

          {/* Additionals Button */}
          <Link href="/additionals" style={{ textDecoration: "none", color: "inherit" }}>
            <div 
              style={{ 
                backgroundColor: "white", 
                borderRadius: "20px", 
                padding: "10px", 
                aspectRatio: "auto", 
                boxShadow: "0 6px 20px rgba(0,0,0,0.06)", 
                cursor: "pointer", 
                display: "flex", 
                flexDirection: "column", 
                alignItems: "center", 
                justifyContent: "center",
              }}
            >
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#6B7280", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <MoreHorizontal size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.additionals')}</span>
            </div>
          </Link>
        </div>
      </section>

    </div>
  );
}
