"use client";

import { AlertTriangle } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { DetectionMonitor } from "@/components/DetectionMonitor";

export default function FallDetectionPage() {
  return (
    <DetectionMonitor
      type="fall_detection"
      title="Fall Monitor"
      idleText="You'll be alerted as soon as the teddy detects a fall."
      alarmTitle="Fall Detected!"
      alarmText="Please check on your child right away."
      spokenAlarm="Emergency. A fall has been detected."
      checkedLabel="I've checked, they're OK"
      eventLabel="Fall"
      icon={AlertTriangle}
      historyQuery={api.alerts.getFallHistory}
    />
  );
}
