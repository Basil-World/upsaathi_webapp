"use client";

import { useEffect, useRef } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

export default function ReminderChecker() {
  const reminders = useQuery(api.reminders.getReminders, {});
  const triggerReminder = useMutation(api.reminders.triggerHardwareReminder);
  const lastTriggeredTime = useRef<string | null>(null);

  useEffect(() => {
    if (!reminders) return;

    const interval = setInterval(() => {
      const now = new Date();
      // Format to "HH:MM" 24-hour style to match our reminder schema
      const currentTimeString = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });

      // Prevent triggering multiple times in the same minute
      if (lastTriggeredTime.current === currentTimeString) return;

      const activeReminder = reminders.find(
        (r) => r.isActive && r.time === currentTimeString
      );

      if (activeReminder) {
        lastTriggeredTime.current = currentTimeString;
        triggerReminder({
          title: activeReminder.title,
          time: activeReminder.time,
        });
        console.log("⏰ REMINDER TRIGGERED:", activeReminder.title);
      }
    }, 15000); // Check every 15 seconds

    return () => clearInterval(interval);
  }, [reminders, triggerReminder]);

  return null; // This is a purely logical component, no UI
}
