import { locale, t } from "@/i18n";
import type { Doc } from "../../convex/_generated/dataModel";

type Reminder = Doc<"reminders">;
export type Upcoming = Reminder & { fireAt: number };

const MINUTE = 60_000;
const startOfDay = (ms: number, addDays = 0) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + addDays).getTime();
};

/** "2:30 PM" */
export const clock = (ms: number) => new Date(ms).toLocaleTimeString(locale() ?? "en-US", { hour: "numeric", minute: "2-digit" });

/** "Today", "Tomorrow" or "Sat, 2 Jan" */
export function dayLabel(ms: number, now: number) {
  if (startOfDay(ms) === startOfDay(now)) return t("Today");
  if (startOfDay(ms) === startOfDay(now, 1)) return t("Tomorrow");
  return dateText(ms, locale());
}

/** "Sat, 2 Jan" */
export function dateText(ms: number, language = "en-US") {
  const d = new Date(ms);
  return `${d.toLocaleDateString(language, { weekday: "short" })}, ${d.getDate()} ${d.toLocaleDateString(language, { month: "short" })}`;
}

/** "now", "in 20 min", "in 3 h", "in 2 days" */
export function inText(ms: number, now: number) {
  const minutes = Math.ceil((ms - now) / MINUTE);
  if (minutes <= 0) return t("now");
  if (minutes < 60) return t("in {minutes} min", { minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("in {hours} h", { hours });
  const days = Math.round((startOfDay(ms) - startOfDay(now)) / (24 * 60 * MINUTE));
  return days === 1 ? t("in 1 day") : t("in {days} days", { days });
}

/** Splits reminders into the ones still to come, soonest first and grouped by day, and the finished ones, latest first. */
export function splitReminders(reminders: Reminder[], now: number) {
  const upcoming = reminders
    .filter((r): r is Upcoming => r.isActive && r.fireAt !== undefined)
    .sort((a, b) => a.fireAt - b.fireAt);
  const days: { label: string; items: Upcoming[] }[] = [];
  for (const r of upcoming) {
    const label = dayLabel(r.fireAt, now);
    if (days.at(-1)?.label === label) days.at(-1)!.items.push(r);
    else days.push({ label, items: [r] });
  }
  const when = (r: Reminder) => r.fireAt ?? r._creationTime;
  const done = reminders.filter((r) => !r.isActive || r.fireAt === undefined).sort((a, b) => when(b) - when(a));
  return { next: upcoming[0] as Upcoming | undefined, days, done };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The next full hour, so a new reminder never starts in the past. */
export function nextHour(now: number) {
  const d = new Date(now);
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return { rawDate: isoDate(d), time: `${pad(d.getHours())}:00` };
}
