"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Phone,
  MessageSquare,
  MapPin,
  AlertTriangle,
  Heart,
  ShieldAlert,
  Navigation,
  CheckCircle2,
  Stethoscope,
  Sparkles,
} from "lucide-react";
import {
  TeddySafetyProfile,
  EMPTY_SAFETY_PROFILE,
  decodeProfileFromQuery,
  getSafetyProfile,
} from "@/utils/safetyProfile";

function SafetyCardContent() {
  const searchParams = useSearchParams();
  const [profile, setProfile] = useState<TeddySafetyProfile>(EMPTY_SAFETY_PROFILE);
  const [loaded, setLoaded] = useState<boolean>(false);

  useEffect(() => {
    const compressedData = searchParams.get("z");
    if (compressedData) {
      const decoded = decodeProfileFromQuery(compressedData, true);
      if (decoded) {
        setProfile(decoded);
        setLoaded(true);
        return;
      }
    }

    const legacyData = searchParams.get("d");
    if (legacyData) {
      const decoded = decodeProfileFromQuery(legacyData, false);
      if (decoded) {
        setProfile(decoded);
        setLoaded(true);
        return;
      }
    }

    // Support basic URL fallback parameters (e.g. ?n=Name&p=Phone&bg=O+)
    const n = searchParams.get("n");
    if (n) {
      const local = getSafetyProfile();
      setProfile({
        ...local,
        childName: n,
        primaryContactPhone: searchParams.get("p") || local.primaryContactPhone,
        bloodGroup: searchParams.get("bg") || local.bloodGroup,
      });
      setLoaded(true);
      return;
    }

    // Fallback to local profile if query string is empty
    const local = getSafetyProfile();
    setProfile(local);
    setLoaded(true);
  }, [searchParams]);

  if (!loaded) {
    return (
      <div style={{ padding: "40px 20px", textAlign: "center", color: "var(--text-muted)" }}>
        Loading emergency safety card...
      </div>
    );
  }

  if (!profile.childName.trim() && !profile.primaryContactPhone.trim()) {
    return (
      <div style={{ padding: "60px 24px", textAlign: "center", color: "var(--text-muted)" }}>
        <h1 style={{ fontSize: "1.4rem", color: "var(--text-main)" }}>Emergency card</h1>
        <p>This link has no emergency information. Scan the QR code on the teddy again.</p>
      </div>
    );
  }

  const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    profile.homeAddress
  )}`;

  const smsText = encodeURIComponent(
    `Hello, I have found ${profile.childName} with their Upsaathi teddy bear. Please call me back at this number.`
  );

  return (
    <div style={{ padding: "0 0 40px" }}>
      {/* Urgent Emergency Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, #DC2626, #B91C1C)",
          color: "#FFFFFF",
          padding: "20px 16px 24px",
          textAlign: "center",
          borderBottomLeftRadius: "24px",
          borderBottomRightRadius: "24px",
          boxShadow: "0 8px 20px rgba(220, 38, 38, 0.25)",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            background: "rgba(255, 255, 255, 0.2)",
            padding: "4px 12px",
            borderRadius: "20px",
            fontSize: "0.75rem",
            fontWeight: 700,
            letterSpacing: "0.05em",
            marginBottom: "10px",
          }}
        >
          <ShieldAlert size={15} /> EMERGENCY SAFETY CARD
        </div>

        <h1 style={{ margin: "4px 0", fontSize: "1.8rem", color: "#FFFFFF", fontWeight: 800 }}>
          {profile.childName}
        </h1>
        {profile.nickname && (
          <p style={{ margin: "0 0 10px", fontSize: "0.9rem", color: "#FEE2E2", fontStyle: "italic" }}>
            Answers to: &ldquo;{profile.nickname}&rdquo;
          </p>
        )}

        {profile.bloodGroup && profile.bloodGroup !== "Unknown" && (
        <div style={{ display: "flex", justifyContent: "center", gap: "8px" }}>
          <span
            style={{
              background: "#FFFFFF",
              color: "#B91C1C",
              padding: "4px 14px",
              borderRadius: "16px",
              fontSize: "0.85rem",
              fontWeight: 800,
            }}
          >
            🩸 Blood Group: {profile.bloodGroup}
          </span>
        </div>
        )}
      </div>

      <div style={{ padding: "20px 16px" }}>
        {/* Notice for Responder */}
        <div
          style={{
            background: "#FFFBEB",
            border: "1px solid #FCD34D",
            borderRadius: "14px",
            padding: "12px 14px",
            marginBottom: "18px",
            fontSize: "0.82rem",
            color: "#92400E",
            lineHeight: 1.45,
          }}
        >
          <strong>Found this child or teddy?</strong> Please use the buttons below to contact the parents immediately. Non-sensitive medical needs are listed to keep the child safe.
        </div>

        {/* PRIMARY EMERGENCY CONTACT - Big 1-Tap Buttons */}
        <div className="card" style={{ padding: "16px", marginBottom: "16px", border: "2px solid #BBF7D0" }}>
          <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "#047857", textTransform: "uppercase", marginBottom: "4px" }}>
            Primary Emergency Contact ({profile.primaryRelationship})
          </div>
          <div style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--text-main)", marginBottom: "12px" }}>
            {profile.primaryContactName}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <a
              href={`tel:${profile.primaryContactPhone}`}
              className="btn btn-primary"
              style={{
                background: "#059669",
                color: "#FFFFFF",
                textDecoration: "none",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                fontSize: "1rem",
                padding: "14px",
                borderRadius: "14px",
                boxShadow: "0 6px 16px rgba(5, 150, 105, 0.25)",
              }}
            >
              <Phone size={20} /> Call Primary Contact ({profile.primaryContactPhone})
            </a>

            <a
              href={`sms:${profile.primaryContactPhone}?body=${smsText}`}
              className="btn btn-secondary"
              style={{
                textDecoration: "none",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                fontSize: "0.9rem",
                padding: "12px",
                borderRadius: "14px",
              }}
            >
              <MessageSquare size={18} /> Send Instant SMS Alert
            </a>
          </div>
        </div>

        {/* SECONDARY EMERGENCY CONTACT (If available) */}
        {profile.secondaryContactPhone && (
          <div className="card" style={{ padding: "16px", marginBottom: "16px" }}>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", marginBottom: "4px" }}>
              Secondary Contact ({profile.secondaryRelationship || "Contact"})
            </div>
            <div style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--text-main)", marginBottom: "10px" }}>
              {profile.secondaryContactName || "Emergency Contact"}
            </div>

            <a
              href={`tel:${profile.secondaryContactPhone}`}
              className="btn btn-secondary"
              style={{
                textDecoration: "none",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                fontSize: "0.9rem",
                padding: "10px",
                borderRadius: "12px",
              }}
            >
              <Phone size={16} /> Call {profile.secondaryContactPhone}
            </a>
          </div>
        )}

        {/* CRITICAL WEAKNESSES & SENSORY TRIGGERS */}
        {profile.weaknesses.length > 0 && (
          <div className="card" style={{ padding: "16px", marginBottom: "16px", border: "1.5px solid #FECACA" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#DC2626", marginBottom: "10px" }}>
              <AlertTriangle size={18} />
              <h3 style={{ margin: 0, fontSize: "1rem", color: "#DC2626" }}>
                Critical Needs & Weaknesses
              </h3>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {profile.weaknesses.map((w, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    background: "#FEF2F2",
                    padding: "8px 12px",
                    borderRadius: "10px",
                    color: "#991B1B",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                  }}
                >
                  <span style={{ fontSize: "14px" }}>⚠️</span>
                  <span>{w}</span>
                </div>
              ))}
            </div>

            {profile.customWeaknessText && (
              <p style={{ margin: "10px 0 0", fontSize: "0.82rem", color: "#7F1D1D", fontStyle: "italic" }}>
                Note: {profile.customWeaknessText}
              </p>
            )}
          </div>
        )}

        {/* COMFORT / SOOTHING INSTRUCTIONS */}
        {profile.soothingInstructions && (
          <div className="card" style={{ padding: "16px", marginBottom: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--primary-color)", marginBottom: "8px" }}>
              <Heart size={18} />
              <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-main)" }}>
                How to Comfort the Child
              </h3>
            </div>
            <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-main)", lineHeight: 1.5 }}>
              {profile.soothingInstructions}
            </p>
          </div>
        )}

        {/* HOME ADDRESS & MAP DIRECTIONS */}
        {profile.homeAddress && (
          <div className="card" style={{ padding: "16px", marginBottom: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#2563EB", marginBottom: "8px" }}>
              <MapPin size={18} />
              <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-main)" }}>
                Home Address
              </h3>
            </div>
            <p style={{ margin: "0 0 12px", fontSize: "0.85rem", color: "var(--text-main)", lineHeight: 1.45 }}>
              {profile.homeAddress}
            </p>

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
              style={{
                textDecoration: "none",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "8px",
                fontSize: "0.85rem",
                padding: "10px",
                borderRadius: "10px",
              }}
            >
              <Navigation size={16} /> Open in Google Maps
            </a>
          </div>
        )}

        {/* PEDIATRICIAN & CLINIC INFO */}
        {profile.doctorHospitalInfo && (
          <div className="card" style={{ padding: "14px 16px", marginBottom: "16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--text-muted)", marginBottom: "4px" }}>
              <Stethoscope size={16} />
              <span style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase" }}>
                Pediatrician / Hospital
              </span>
            </div>
            <div style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-main)" }}>
              {profile.doctorHospitalInfo}
            </div>
          </div>
        )}

        {/* Footer info */}
        <div style={{ textAlign: "center", marginTop: "24px", color: "var(--text-muted)", fontSize: "0.75rem" }}>
          <div style={{ fontWeight: 600, color: "var(--text-main)" }}>🧸 Upsaathi Safe Companion</div>
          <div>Smart Emergency Identification for Special Needs Care</div>
        </div>
      </div>
    </div>
  );
}

export default function SafetyCardPage() {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "40px 20px", textAlign: "center" }}>
          Loading Emergency Safety Card...
        </div>
      }
    >
      <SafetyCardContent />
    </Suspense>
  );
}
