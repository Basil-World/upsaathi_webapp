"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { 
  ArrowLeft, 
  Edit3, 
  Globe, 
  CircleDollarSign, 
  Layout, 
  ShieldCheck, 
  Smartphone, 
  Lock, 
  ChevronRight 
} from "lucide-react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

export default function ProfilePage() {
  const router = useRouter();
  const user = useQuery(api.users.getUser);

  const handleBack = () => {
    router.back();
  };

  return (
    <div style={{
      minHeight: "100dvh",
      background: "linear-gradient(135deg, #fefdfa 0%, #faeee5 100%)",
      fontFamily: "sans-serif",
      display: "flex",
      flexDirection: "column",
      padding: "24px 20px"
    }}>
      
      {/* Header */}
      <header style={{ display: "flex", alignItems: "center", marginBottom: "24px" }}>
        <button 
          onClick={handleBack}
          style={{ 
            background: "white", 
            border: "none", 
            borderRadius: "50%", 
            width: "40px", 
            height: "40px", 
            display: "flex", 
            alignItems: "center", 
            justifyContent: "center",
            boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
            cursor: "pointer",
            marginRight: "16px"
          }}
        >
          <ArrowLeft size={20} color="#333" />
        </button>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, color: "#111", margin: 0 }}>Profile</h1>
      </header>

      {/* Main Profile Card */}
      <div style={{
        backgroundColor: "white",
        borderRadius: "24px",
        padding: "32px 20px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        boxShadow: "0 10px 40px rgba(0,0,0,0.03)",
        marginBottom: "24px"
      }}>
        {/* Avatar */}
        <div style={{
          width: "90px",
          height: "90px",
          borderRadius: "50%",
          backgroundColor: "#e5e7eb",
          overflow: "hidden",
          marginBottom: "16px",
          boxShadow: "0 4px 12px rgba(0,0,0,0.08)"
        }}>
          {/* We'll use a placeholder gradient for the avatar */}
          <div style={{ width: "100%", height: "100%", background: "linear-gradient(45deg, #a78bfa, #f472b6)" }} />
        </div>

        {/* Info */}
        <h2 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#1f2937", margin: "0 0 4px 0" }}>{user?.name || "..."}</h2>
        <p style={{ fontSize: "0.85rem", color: "#6b7280", margin: "0 0 8px 0" }}>{user?.email || "..."}</p>
        <p style={{ fontSize: "0.75rem", color: "#9ca3af", margin: "0 0 24px 0" }}>{user?.role} &nbsp;•&nbsp; 📍 {user?.location}</p>

        {/* Edit Button */}
        <button style={{
          backgroundColor: "#f97316", // bright orange
          color: "white",
          border: "none",
          borderRadius: "100px",
          padding: "12px 28px",
          display: "flex",
          alignItems: "center",
          gap: "8px",
          fontSize: "0.9rem",
          fontWeight: 600,
          cursor: "pointer",
          boxShadow: "0 4px 14px rgba(249, 115, 22, 0.3)"
        }}>
          <Edit3 size={18} />
          Edit Profile
        </button>
      </div>

      {/* Settings List 1 */}
      <div style={{
        backgroundColor: "white",
        borderRadius: "16px",
        padding: "8px 16px",
        marginBottom: "16px",
        boxShadow: "0 4px 20px rgba(0,0,0,0.02)"
      }}>
        <SettingsItem icon={<Globe size={20} color="#374151" />} label="Language" />
        <SettingsItem icon={<Layout size={20} color="#374151" />} label="Appearance" isLast />
      </div>

      {/* Settings List 2 */}
      <div style={{
        backgroundColor: "white",
        borderRadius: "16px",
        padding: "8px 16px",
        marginBottom: "32px",
        boxShadow: "0 4px 20px rgba(0,0,0,0.02)"
      }}>
        <SettingsItem icon={<ShieldCheck size={20} color="#374151" />} label="Application Security" />
        <SettingsItem icon={<Smartphone size={20} color="#374151" />} label="Manage Devices" />
        <SettingsItem icon={<Lock size={20} color="#374151" />} label="Change Password" isLast />
      </div>

    </div>
  );
}

// Helper component for settings rows
function SettingsItem({ icon, label, isLast = false }: { icon: React.ReactNode; label: string; isLast?: boolean }) {
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 0",
      borderBottom: isLast ? "none" : "1px solid #f3f4f6",
      cursor: "pointer"
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
        {icon}
        <span style={{ fontSize: "0.95rem", fontWeight: 500, color: "#1f2937" }}>{label}</span>
      </div>
      <ChevronRight size={20} color="#9ca3af" />
    </div>
  );
}
