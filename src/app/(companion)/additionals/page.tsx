"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { ChevronLeft, Hand, Radio, Activity } from "lucide-react";
import { useRouter } from "next/navigation";

export default function AdditionalsPage() {
  const { t } = useLanguage();
  const router = useRouter();

  return (
    <div style={{ position: "relative", minHeight: "100dvh", backgroundColor: "#FAFAFA", display: "flex", flexDirection: "column" }}>
      {/* Decorative Wave Background */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "130px", overflow: "hidden", zIndex: 0 }}>
        <svg viewBox="0 0 400 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }}>
          <path d="M0,0 L400,0 L400,100 C300,100 200,30 0,70 Z" fill="#FACC15" opacity="0.9" />
          <path d="M0,0 L400,0 L400,65 C250,100 150,20 0,50 Z" fill="#EF4444" opacity="0.95" />
          <path d="M250,0 L400,0 L400,40 C350,60 300,30 250,0 Z" fill="#3B82F6" />
        </svg>
      </div>

      {/* Header */}
      <header style={{ position: "relative", zIndex: 1, padding: "70px 24px 30px 24px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <button
            onClick={() => router.back()}
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              backgroundColor: "rgba(0,0,0,0.05)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: "1px solid rgba(0,0,0,0.1)",
              cursor: "pointer",
              color: "#333"
            }}
          >
            <ChevronLeft size={24} />
          </button>
          <h1 style={{ margin: 0, fontSize: "1.8rem", fontWeight: 800, color: "#333" }}>
            Additionals
          </h1>
        </div>
      </header>

      {/* Main Grid */}
      <section style={{ position: "relative", zIndex: 1, padding: "0 24px", flex: 1 }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          
          {/* Sign to Speech Card */}
          <Link href="/sign" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#06B6D4", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Hand size={24} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.signToSpeech')}</span>
            </div>
          </Link>

          {/* Cry Detection & Auto-Soothing Card */}
          <Link href="/cry-detection" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#F97316", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Radio size={32} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px" }}>{t('home.cryMonitor')}</span>
            </div>
          </Link>

          {/* Fall Detection Card */}
          <Link href="/fall-detection" style={{ textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", backgroundColor: "white", borderRadius: "20px", padding: "10px", aspectRatio: "auto", boxShadow: "0 6px 20px rgba(0,0,0,0.06)", cursor: "pointer" }}>
              <div style={{ width: "68px", height: "68px", borderRadius: "50%", backgroundColor: "#EF4444", color: "white", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: "18px" }}>
                <Activity size={32} />
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#555", textTransform: "uppercase", letterSpacing: "0.5px", textAlign: "center" }}>Fall Monitor</span>
            </div>
          </Link>
          
        </div>
      </section>
    </div>
  );
}
