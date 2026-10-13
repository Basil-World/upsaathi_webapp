"use client";

import { Activity } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { DetectionMonitor } from "@/components/DetectionMonitor";

export default function CryDetectionPage() {
  return (
    <DetectionMonitor
      type="cry_detection"
      title="Cry Monitor"
      idleText="You'll be alerted as soon as the teddy hears crying."
      alarmTitle="Cry Detected!"
      alarmText="Please check on your child."
      spokenAlarm="Distress signal detected. Baby is crying."
      checkedLabel="I've checked on the baby"
      eventLabel="Crying"
      icon={Activity}
      historyQuery={api.alerts.getCryHistory}
    />
  );
}
