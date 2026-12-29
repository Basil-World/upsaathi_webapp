"use client";

import { Activity } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { DetectionMonitor } from "@/components/DetectionMonitor";
import { t } from "@/i18n";

export default function CryDetectionPage() {
  return (
    <DetectionMonitor
      type="cry_detection"
      title={t("Cry Monitor")}
      idleText={t("You'll be alerted as soon as the teddy hears crying.")}
      alarmTitle={t("Cry Detected!")}
      alarmText={t("Please check on your child.")}
      spokenAlarm="Distress signal detected. Baby is crying."
      checkedLabel={t("I've checked on my child")}
      eventLabel={t("Crying")}
      icon={Activity}
      historyQuery={api.alerts.getCryHistory}
    />
  );
}
