"use client";

import { useConnectionLost } from "@/hooks/useConnectionLost";
import { colors } from "@/components/ui";
import { t } from "@/i18n";

export default function OfflineBar() {
  if (!useConnectionLost()) return null;
  return (
    <div role="alert" style={{ position: "sticky", top: 0, zIndex: 900, padding: "10px 20px", backgroundColor: colors.warningSoft, color: "#92400E", fontSize: "0.9rem", fontWeight: 600 }}>
      {t("This phone is offline. Alerts won't arrive until it reconnects.")}
    </div>
  );
}
