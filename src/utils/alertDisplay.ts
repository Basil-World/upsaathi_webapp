import { useEffect, useState } from "react";
import { locale, t, type Key } from "@/i18n";
import type { Doc } from "../../convex/_generated/dataModel";

// An unresolved alert counts as "happening now" (banner + alarm screen) until
// this long after its most recent detection. Older unresolved alerts still show
// in the notifications list and history.
export const ACTIVE_ALERT_WINDOW_MS = 10 * 60 * 1000;

export const lastSeenAt = (alert: Doc<"alerts">) => alert.lastDetectedAt ?? alert.timestamp;

export const isActiveAlert = (alert: Doc<"alerts">, now: number) =>
  !alert.resolved && now - lastSeenAt(alert) < ACTIVE_ALERT_WINDOW_MS;

export const alertTitle = (type: string) =>
  t(type === "fall_detection" ? "Fall detected" : type === "reminder" ? "Reminder" : "Crying detected");

/** What a reminder alert says, in the language of this phone. Older ones only have the teddy's own words. */
export const reminderMessage = ({ message, said }: Doc<"alerts">) => (said ? t("It is {time}, time for {title}", said) : message);

/** How many alerts of one kind are waiting for a check. "I've checked" clears all of them. */
export const waitingCount = (alerts: Doc<"alerts">[] | undefined, type: string) => (alerts ?? []).filter((a) => a.type === type).length;

/** Said next to "I've checked" when that clears more than the alert on the screen; null for a single one. */
export function clearsText(count: number, type: string) {
  if (count < 2) return null;
  const others = count - 1;
  const text: Key = type === "fall_detection"
    ? others === 1 ? "This also checks off 1 other fall still waiting." : "This also checks off {others} other falls still waiting."
    : others === 1 ? "This also checks off 1 other cry still waiting." : "This also checks off {others} other cries still waiting.";
  return t(text, { others });
}

export const alertRoute = (type: string) =>
  type === "fall_detection" ? "/fall-detection" : type === "reminder" ? "/reminders" : "/cry-detection";

export function formatWhen(ms: number, now: number) {
  const date = new Date(ms);
  const time = date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (new Date(now).toDateString() === date.toDateString()) return time;
  return `${date.toLocaleDateString(locale(), { day: "numeric", month: "short" })}, ${time}`;
}

export function formatAgo(ms: number, now: number) {
  const seconds = Math.max(0, Math.round((now - ms) / 1000));
  if (seconds < 10) return t("just now");
  if (seconds < 60) return t("{seconds}s ago", { seconds });
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("{minutes} min ago", { minutes });
  const hours = Math.round(minutes / 60);
  return hours < 48 ? t("{hours} h ago", { hours }) : t("{days} days ago", { days: Math.round(hours / 24) });
}

// Re-render periodically so time-based state (active window, "x min ago") stays current.
export function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
