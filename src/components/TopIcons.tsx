"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { Bell, UserRound } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { colors, roundIconButton } from "@/components/ui";
import { currentLanguage, t } from "@/i18n";

const iconStyle = { ...roundIconButton, position: "relative", color: "#213592", boxShadow: "0 3px 10px rgba(20,30,70,0.12)" } as const;

/** Notifications (with how many cries and falls nobody checked yet) and profile, top right on the main pages. */
export function TopIcons() {
  const unchecked = useQuery(api.alerts.getAlerts)?.filter((a) => a.type !== "reminder").length ?? 0;
  return (
    <div lang={currentLanguage()} style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
      <Link href="/alerts" aria-label={unchecked ? t("Notifications, {unchecked} not checked", { unchecked }) : t("Notifications")} style={iconStyle}>
        <Bell size={20} />
        {unchecked > 0 && (
          <span aria-hidden style={{ position: "absolute", top: "-5px", right: "-5px", minWidth: "20px", height: "20px", padding: "0 5px", borderRadius: "10px", backgroundColor: colors.danger, color: "#fff", fontSize: "0.82rem", fontWeight: 700, lineHeight: "20px", textAlign: "center" }}>
            {unchecked > 9 ? "9+" : unchecked}
          </span>
        )}
      </Link>
      <Link href="/profile" aria-label={t("Profile")} style={iconStyle}><UserRound size={20} /></Link>
    </div>
  );
}
