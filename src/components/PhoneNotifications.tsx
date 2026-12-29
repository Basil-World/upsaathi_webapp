"use client";

import { useState } from "react";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { usePhoneNotifications, type NotificationStatus } from "@/hooks/usePhoneNotifications";
import { buttonStyle, cardStyle, colors } from "@/components/ui";
import { t, type Key } from "@/i18n";

const TEXT: Record<NotificationStatus, Key> = {
  checking: "Checking…",
  on: "On. This phone is told about crying and falls, also when the app is closed.",
  off: "Off. You only see alerts while the app is open.",
  blocked: "Blocked. Allow notifications for Upsaathi in this phone's settings, then reopen the app.",
  "needs-install": "On iPhone, first add the app to your Home Screen: tap Share, then Add to Home Screen. Open Upsaathi from there and turn this on.",
  unsupported: "This browser can't show notifications. Try Chrome on Android, or the Home Screen app on iPhone.",
};

/** Profile page: turn cry and fall notifications on or off for this phone. */
export function PhoneNotifications() {
  const { status, busy, error, turnOn, turnOff, test } = usePhoneNotifications();
  const [tested, setTested] = useState(false);
  return (
    <div id="notifications" style={{ ...cardStyle, scrollMarginTop: "16px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <BellRing size={22} color={status === "on" ? colors.success : colors.primary} style={{ flexShrink: 0 }} />
        <div role="status" style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600 }}>{t("Phone notifications")}</div>
          <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{busy && status === "off" ? t("Turning on. The first time can take up to a minute.") : t(TEXT[status])}</div>
        </div>
        {status === "off" && (
          <button onClick={() => void turnOn()} disabled={busy} style={{ ...buttonStyle("primary", { small: true }), flexShrink: 0, opacity: busy ? 0.6 : 1 }}>
            {busy ? t("Wait…") : t("Turn on")}
          </button>
        )}
      </div>
      {status === "on" && (
        <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
          <button onClick={() => { setTested(false); void turnOff(); }} disabled={busy} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>{t("Turn off")}</button>
          <button onClick={() => { setTested(true); void test(); }} disabled={busy} style={{ ...buttonStyle("primary", { small: true }), flex: 1 }}>{t("Send a test")}</button>
        </div>
      )}
      {status === "on" && tested && !error && (
        <p style={{ margin: "10px 0 0", fontSize: "0.85rem" }}>
          {t("Sent. It should appear within a few seconds. If it doesn't, check the phone's notification settings, silent mode and battery saver.")}
        </p>
      )}
      {error && <p role="alert" style={{ margin: "10px 0 0", fontSize: "0.85rem", color: colors.danger }}>{error}</p>}
    </div>
  );
}

/** Cry and fall pages: a reminder while this phone could get notifications but doesn't. */
export function NotificationsHint() {
  const { status } = usePhoneNotifications();
  if (status !== "off" && status !== "needs-install" && status !== "blocked") return null;
  return (
    <Link href="/profile#notifications" style={{ ...cardStyle, display: "flex", alignItems: "center", gap: "12px", textDecoration: "none", backgroundColor: colors.warningSoft, color: "#92400E", fontSize: "0.9rem" }}>
      <BellRing size={20} style={{ flexShrink: 0 }} />{" "}{t("Turn on phone notifications to be alerted when the app is closed.")}
    </Link>
  );
}
