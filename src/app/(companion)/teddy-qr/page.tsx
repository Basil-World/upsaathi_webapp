"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  ShieldAlert,
  QrCode,
  Download,
  Printer,
  ExternalLink,
  Save,
  Phone,
  MapPin,
  HeartPulse,
  AlertTriangle,
  Sparkles,
  Check,
  Copy,
  Info,
  Sliders,
  MessageSquare,
  Home,
  Plus,
  Share2,
  Edit2,
  ArrowLeft,
} from "lucide-react";
import {
  TeddySafetyProfile,
  BLOOD_GROUPS,
  COMMON_WEAKNESS_PRESETS,
  getSafetyProfile,
  saveSafetyProfile,
  encodeProfileToUrl,
} from "@/utils/safetyProfile";

export default function TeddyQRPage() {
  const [activeTab, setActiveTab] = useState<"badge" | "edit">("badge");
  const [profile, setProfile] = useState<TeddySafetyProfile>(getSafetyProfile());
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [safetyCardUrl, setSafetyCardUrl] = useState<string>("");
  const [savedNotice, setSavedNotice] = useState<boolean>(false);
  const [copiedNotice, setCopiedNotice] = useState<boolean>(false);
  const [customWeaknessInput, setCustomWeaknessInput] = useState<string>("");
  const router = useRouter();

  // Load and generate QR Code
  useEffect(() => {
    const saved = getSafetyProfile();
    setProfile(saved);
  }, []);

  // Update QR Code whenever profile updates
  useEffect(() => {
    const generateQR = async () => {
      const plainText = `Name: ${profile.childName}
Address: ${profile.homeAddress}
Phone: ${profile.primaryContactPhone}
Emergency Contact: ${profile.primaryContactName}
Blood Group: ${profile.bloodGroup}`;

      setSafetyCardUrl(plainText);

      try {
        // Primary: Level "M" (Standard 15% error recovery, optimal density and camera scanning)
        const url = await QRCode.toDataURL(plainText, {
          errorCorrectionLevel: "M",
          margin: 2,
          width: 320,
          color: {
            dark: "#000000",
            light: "#FFFFFF",
          },
        });
        setQrDataUrl(url);
      } catch (err) {
        console.warn("Retrying QR with Low error correction:", err);
        try {
          // Secondary: Level "L" (Max capacity ~3,000 chars)
          const url = await QRCode.toDataURL(plainText, {
            errorCorrectionLevel: "L",
            margin: 2,
            width: 320,
            color: {
              dark: "#1E1B4B",
              light: "#FFFFFF",
            },
          });
          setQrDataUrl(url);
        } catch (retryErr) {
          console.error("Final QR generation fallback error:", retryErr);
        }
      }
    };
    generateQR();
  }, [profile]);

  // Handle Form Submit
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    saveSafetyProfile(profile);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
    setActiveTab("badge");
  };

  // Toggle Weakness Preset Chip
  const toggleWeakness = (weakness: string) => {
    const exists = profile.weaknesses.includes(weakness);
    let updated: string[];
    if (exists) {
      updated = profile.weaknesses.filter((w) => w !== weakness);
    } else {
      updated = [...profile.weaknesses, weakness];
    }
    setProfile({ ...profile, weaknesses: updated });
  };

  // Add Custom Weakness
  const handleAddCustomWeakness = () => {
    if (!customWeaknessInput.trim()) return;
    if (!profile.weaknesses.includes(customWeaknessInput.trim())) {
      setProfile({
        ...profile,
        weaknesses: [...profile.weaknesses, customWeaknessInput.trim()],
      });
    }
    setCustomWeaknessInput("");
  };

  // Remove Weakness
  const handleRemoveWeakness = (item: string) => {
    setProfile({
      ...profile,
      weaknesses: profile.weaknesses.filter((w) => w !== item),
    });
  };

  // Download Badge Image
  const handleDownloadQR = () => {
    if (!qrDataUrl) return;
    const a = document.createElement("a");
    a.href = qrDataUrl;
    a.download = `${profile.childName.replace(/\s+/g, "_")}_Teddy_Safety_QR.png`;
    a.click();
  };

  // Copy Public Link
  const handleCopyLink = () => {
    if (!safetyCardUrl) return;
    navigator.clipboard.writeText(safetyCardUrl);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2500);
  };

  const { t } = require("@/context/LanguageContext").useLanguage();

  return (
    <div style={{ position: "relative", minHeight: "100vh", backgroundColor: "#EA1212", display: "flex", flexDirection: "column" }}>
      {/* Back Button */}
      <button 
        onClick={() => router.back()}
        style={{
          position: "absolute",
          top: "20px",
          left: "20px",
          zIndex: 100,
          background: "rgba(255, 255, 255, 0.2)",
          border: "none",
          borderRadius: "50%",
          width: "40px",
          height: "40px",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "white",
          cursor: "pointer",
        }}
      >
        <ArrowLeft size={24} />
      </button>

      {/* Main Red Area with Centered QR Code */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
        <div
          style={{
            background: "#FFFFFF",
            padding: "24px",
            borderRadius: "32px",
            boxShadow: "0 8px 32px rgba(0,0,0,0.15)",
          }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR Code"
              style={{ width: "240px", height: "240px", display: "block", borderRadius: "10px" }}
            />
          ) : (
            <div style={{ width: "240px", height: "240px", display: "flex", alignItems: "center", justifyContent: "center" }}>
              Generating...
            </div>
          )}
        </div>
      </div>

      {/* Bottom White Sheet */}
      <div
        style={{
          backgroundColor: "#FFFFFF",
          borderRadius: "40px 40px 0 0",
          padding: "20px 32px 100px 32px",
          boxShadow: "0 -8px 24px rgba(0,0,0,0.08)",
          display: "flex",
          flexDirection: "column",
          gap: "40px",
        }}
      >
        {/* Action Buttons Row */}
        <div style={{ display: "flex", justifyContent: "space-around", alignItems: "center" }}>
          <button
            onClick={() => alert("Downloading...")}
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              backgroundColor: "#FFFFFF",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#2C3E50",
              boxShadow: "0 12px 24px rgba(0,0,0,0.08), 0 4px 8px rgba(0,0,0,0.04)",
              transition: "transform 0.2s ease"
            }}
          >
            <Download size={26} strokeWidth={2.5} />
          </button>
          <button
            onClick={() => setActiveTab(activeTab === "badge" ? "edit" : "badge")}
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              backgroundColor: "#FFFFFF",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#2C3E50",
              boxShadow: "0 12px 24px rgba(0,0,0,0.08), 0 4px 8px rgba(0,0,0,0.04)",
              transition: "transform 0.2s ease"
            }}
          >
            <Edit2 size={26} strokeWidth={2.5} />
          </button>
          <button
            onClick={() => {
              if (navigator.share) {
                navigator.share({ title: 'Teddy QR Profile', url: safetyCardUrl }).catch(() => {});
              } else {
                navigator.clipboard.writeText(safetyCardUrl);
                alert("Link copied to clipboard!");
              }
            }}
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              backgroundColor: "#FFFFFF",
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#2C3E50",
              boxShadow: "0 12px 24px rgba(0,0,0,0.08), 0 4px 8px rgba(0,0,0,0.04)",
              transition: "transform 0.2s ease"
            }}
          >
            <Share2 size={26} strokeWidth={2.5} />
          </button>
        </div>

        {/* Edit Form (Hidden by default, shown when settings clicked) */}
        {activeTab === "edit" && (
          <div style={{ maxHeight: "40vh", overflowY: "auto", padding: "4px" }}>
            <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>Name *</label>
                <input
                  type="text"
                  required
                  value={profile.childName}
                  onChange={(e) => setProfile({ ...profile, childName: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #CBD5E1", fontSize: "0.9rem" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>Address</label>
                <input
                  type="text"
                  value={profile.homeAddress}
                  onChange={(e) => setProfile({ ...profile, homeAddress: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #CBD5E1", fontSize: "0.9rem" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>Phone</label>
                <input
                  type="text"
                  value={profile.primaryContactPhone}
                  onChange={(e) => setProfile({ ...profile, primaryContactPhone: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #CBD5E1", fontSize: "0.9rem" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>Emergency Contact Name</label>
                <input
                  type="text"
                  value={profile.primaryContactName}
                  onChange={(e) => setProfile({ ...profile, primaryContactName: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #CBD5E1", fontSize: "0.9rem" }}
                />
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>Blood Group</label>
                <input
                  type="text"
                  value={profile.bloodGroup}
                  onChange={(e) => setProfile({ ...profile, bloodGroup: e.target.value })}
                  style={{ width: "100%", padding: "10px", borderRadius: "10px", border: "1px solid #CBD5E1", fontSize: "0.9rem" }}
                />
              </div>
              <button
                type="submit"
                style={{ background: "#334155", color: "white", padding: "12px", borderRadius: "10px", border: "none", fontWeight: "bold", cursor: "pointer" }}
              >
                Save Changes
              </button>
            </form>
          </div>
        )}

      </div>
    </div>
  );
}
