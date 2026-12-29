"use client";

import { AlertTriangle } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { DetectionMonitor } from "@/components/DetectionMonitor";
import { t } from "@/i18n";

export default function FallDetectionPage() {
  return (
    <DetectionMonitor
      type="fall_detection"
      title={t("Fall Monitor")}
      idleText={t("You'll be alerted as soon as the teddy detects a fall.")}
      alarmTitle={t("Fall Detected!")}
      alarmText={t("Please check on your child right away.")}
      spokenAlarm="Emergency. A fall has been detected."
      checkedLabel={t("I've checked, they're OK")}
      eventLabel={t("Fall")}
      icon={AlertTriangle}
      historyQuery={api.alerts.getFallHistory}
    />
  );
}
