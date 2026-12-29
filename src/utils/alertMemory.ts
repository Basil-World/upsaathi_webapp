import type { Doc } from "../../convex/_generated/dataModel";
import { repeatWindowMs } from "../../convex/alertRules";
import { lastSeenAt } from "./alertDisplay";
import { giveWayToAlert } from "./voice";

// What this phone has already shown, so one cry or fall alerts once: remembered in
// browser storage, so reopening the app doesn't bring a closed alert back.

const CLOSED_KEY = "upsaathi_alerts_closed"; // { [alert type]: when its banner was last closed }
const SPOKEN_KEY = "upsaathi_alerts_spoken"; // ids already announced

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked: still works until the page is reloaded
  }
}

export type ClosedAt = Record<string, number>;
export const readClosedAt = () => read<ClosedAt>(CLOSED_KEY, {});
export const saveClosedAt = (closedAt: ClosedAt) => write(CLOSED_KEY, closedAt);

/** Closed, and not detected again since the repeat window ended. */
export const isClosed = (alert: Doc<"alerts">, closedAt: ClosedAt) => {
  const at = closedAt[alert.type];
  return at !== undefined && lastSeenAt(alert) < at + repeatWindowMs(alert.type);
};

let spoken: string[] | null = null;

/** Says an alert out loud the first time only, whichever screen shows it. */
export function announceOnce(alertId: string, text: string) {
  spoken ??= read<string[]>(SPOKEN_KEY, []);
  if (spoken.includes(alertId)) return;
  spoken = [...spoken, alertId].slice(-50);
  write(SPOKEN_KEY, spoken);
  giveWayToAlert(); // a story being read must not hold up "Fall detected"
  if ("speechSynthesis" in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}
