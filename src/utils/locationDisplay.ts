import type { Doc } from "../../convex/_generated/dataModel";
import { t } from "@/i18n";
import { formatAgo } from "./alertDisplay";

// The teddy reports its position every 30 s, so 4 missed reports means it stopped
export const GPS_STALE_MS = 2 * 60 * 1000;

export type LocationState = "ok" | "fail" | "idle";

/** One-line GPS status. An old position is never described as the current one. */
export function locationStatus(
  location: Doc<"device_locations"> | null | undefined,
  now: number,
): { state: LocationState; text: string } {
  if (location === undefined) return { state: "idle", text: t("Checking…") };
  if (location === null) return { state: "idle", text: t("No GPS connected yet") };
  const last = location.fixAt === undefined ? "" : ` · ${t("last position {ago}", { ago: formatAgo(location.fixAt, now) })}`;
  if (now - location.lastSeen > GPS_STALE_MS) {
    return { state: "fail", text: last ? t("Offline") + last : t("Offline · seen {ago}", { ago: formatAgo(location.lastSeen, now) }) };
  }
  if (!location.hasFix) return { state: "idle", text: t("Searching for satellites") + last };
  return { state: "ok", text: t("Live · updated {ago}", { ago: formatAgo(location.lastSeen, now) }) };
}
