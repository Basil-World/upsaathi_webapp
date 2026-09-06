"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { publishReminderToTeddy } from "@/utils/mqttService";

export default function ReminderEngine() {
  const [hasInteracted, setHasInteracted] = useState(false);
  const lastSpokenMinuteRef = useRef<string | null>(null);

  const allReminders = useQuery(api.reminders.getReminders, {});
  const triggerHardwareReminder = useMutation(api.reminders.triggerHardwareReminder);

  // Ask for interaction on mount to allow audio to play locally if needed
  useEffect(() => {
    const unlockAudio = () => {
      setHasInteracted(true);
      document.removeEventListener("click", unlockAudio);
      document.removeEventListener("touchstart", unlockAudio);
    };
    document.addEventListener("click", unlockAudio);
    document.addEventListener("touchstart", unlockAudio);
    return () => {
      document.removeEventListener("click", unlockAudio);
      document.removeEventListener("touchstart", unlockAudio);
    };
  }, []);

  useEffect(() => {
    if (!allReminders) return;

    const checkReminders = () => {
      try {
        const now = new Date();
        const currentHour = now.getHours().toString().padStart(2, "0");
        const currentMinute = now.getMinutes().toString().padStart(2, "0");
        const currentTimeString = `${currentHour}:${currentMinute}`;
        
        // Prevent triggering the same reminder multiple times within the same minute
        const currentMinuteKey = currentTimeString;

        if (lastSpokenMinuteRef.current === currentMinuteKey) return;

        let triggeredSomething = false;

        for (const reminder of allReminders) {
          if (reminder.isActive && reminder.time === currentTimeString) {
            
            // 1. Trigger Convex (Inserts to `alerts` for dynamic island and `hardware_commands` for ESP32)
            triggerHardwareReminder({
              title: reminder.title,
              time: reminder.time
            });

            // 2. Also send via MQTT if ESP32 uses MQTT
            try {
              publishReminderToTeddy({
                id: reminder._id,
                text: reminder.title,
                time: reminder.time,
                repeat: false
              });
            } catch (e) {}

            triggeredSomething = true;
          }
        }

        if (triggeredSomething) {
          lastSpokenMinuteRef.current = currentMinuteKey;
        }
      } catch (e) {
        console.error("Error checking reminders", e);
      }
    };

    checkReminders();
    const intervalId = setInterval(checkReminders, 10000);
    return () => clearInterval(intervalId);
  }, [allReminders, triggerHardwareReminder]);

  return null;
}
