import { currentLanguage, locale, t, type Key } from "@/i18n";

// Turns the times of cries and falls into days of the caregiver's own time zone.

export const DAYS = 7;
const HOUR_MS = 60 * 60 * 1000;
const PARTS = ["Night", "Morning", "Afternoon", "Evening"] as const; // 6 hours each, from midnight

export type Detections = {
  cries: number[];
  falls: { id: string; at: number; checked: boolean; outcome?: string; note?: string }[];
  reasons?: { at: number; outcome: string; note?: string }[]; // why the child cried, when a caregiver said
  falseAlarms?: { at: number; type: string }[]; // not counted as cries or falls
  medicine?: { id: string; at: number; name: string; outcome?: string; answeredAt?: number; answeredBy?: string }[]; // newest first
  onlineHours: number[];
  trackedFrom: number | null;
};

/** Midnight `daysAgo` days ago. Goes through the calendar, as not every day has 24 hours. */
function midnight(now: number, daysAgo: number) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
}

/** From when the report needs data: these days and as many before. The same value all day. */
export const reportStart = (now: number, days = DAYS) => midnight(now, 2 * days - 1);

/** The last moment of an earlier report, `back` reports ago; 0 is the one running now. */
export const reportEnd = (now: number, days: number, back: number) => (back === 0 ? now : midnight(now, back * days - 1) - 1);

/** Cries and falls of the `days` days up to `now`, the last of them included. */
export function weekReport(data: Detections, now: number, days = DAYS) {
  const starts = Array.from({ length: days }, (_, i) => midnight(now, days - 1 - i));
  const ends = [...starts.slice(1), now + 1];
  const within = (t: number) => t >= starts[0] && t <= now;
  const inDay = (times: number[], i: number) => times.filter((t) => t >= starts[i] && t < ends[i]).length;
  const from = reportStart(now, days);
  // Half of today is compared with half of yesterday, not with all of it
  const until = days === 1 ? now - 24 * HOUR_MS : starts[0];
  const count = (times: number[]) => {
    const perDay = starts.map((_, i) => inDay(times, i));
    return { perDay, total: perDay.reduce((a, b) => a + b, 0), before: times.filter((t) => t >= from && t < until).length };
  };

  const cryHours = Array.from({ length: 8 }, () => 0); // 3 hours each, from midnight
  for (const t of data.cries) if (within(t)) cryHours[Math.floor(new Date(t).getHours() / 3)]++;
  const cryParts = PARTS.map((_, i) => cryHours[2 * i] + cryHours[2 * i + 1]);
  const most = Math.max(...cryParts);
  const cryTotal = cryParts.reduce((a, b) => a + b, 0);
  const busiest = cryTotal >= 3 && cryParts.filter((n) => n === most).length === 1 ? PARTS[cryParts.indexOf(most)] : null;

  // Days the teddy missed two hours or more, counted only since the app records this
  const { trackedFrom } = data;
  const online = new Set(data.onlineHours);
  const offlineDays = starts.filter((start, i) => {
    if (trackedFrom === null) return false;
    let missed = 0;
    for (let h = Math.ceil(Math.max(start, trackedFrom) / HOUR_MS) * HOUR_MS; h + HOUR_MS <= Math.min(ends[i], now); h += HOUR_MS) {
      if (!online.has(h)) missed++;
    }
    return missed >= 2;
  });

  const reasons = new Map<string, number>();
  for (const r of data.reasons ?? []) if (within(r.at)) reasons.set(r.outcome, (reasons.get(r.outcome) ?? 0) + 1);

  const medicine = (data.medicine ?? []).filter((m) => within(m.at));

  return {
    days: starts,
    medicine,
    given: medicine.filter((m) => m.outcome === "given").length,
    notGiven: medicine.filter((m) => m.outcome === "not_given").length,
    reasons: [...reasons].map(([outcome, count]) => ({ outcome, count })).sort((a, b) => b.count - a.count),
    notes: (data.reasons ?? []).filter((r) => within(r.at) && r.note),
    falseAlarms: (data.falseAlarms ?? []).filter((f) => within(f.at)).length,
    cries: count(data.cries),
    falls: count(data.falls.map((f) => f.at)),
    fallList: data.falls.filter((f) => within(f.at)),
    cryParts: PARTS.map((name, i) => ({ name, count: cryParts[i] })),
    cryHours,
    busiest,
    offlineDays,
    fullyTracked: trackedFrom !== null && trackedFrom <= starts[0],
    trackedFrom,
    // Without this, a time before the teddy was recorded would look like a time without cries
    comparable: trackedFrom !== null && trackedFrom <= from + (days === 1 ? 0 : 24 * HOUR_MS),
  };
}

export type WeekReport = ReturnType<typeof weekReport>;

export function comparedText({ total, before }: { total: number; before: number }, period: Key = "the week before", comparable = true) {
  if (!comparable) return t("Nothing earlier to compare yet");
  if (total === before) return t("Same as {period}", { period: t(period) });
  return t(total < before ? "{n} fewer than {period}" : "{n} more than {period}", { n: Math.abs(total - before), period: t(period) });
}

/** One number per week, for reports too long to show each day. */
export const perWeek = (perDay: number[]) =>
  Array.from({ length: perDay.length / DAYS }, (_, w) => perDay.slice(w * DAYS, (w + 1) * DAYS).reduce((a, b) => a + b, 0));

export const dayName = (ms: number, style: "narrow" | "short" | "long" = "short") => new Date(ms).toLocaleDateString(locale(), { weekday: style });

/** The day's name under a chart. Malayalam's shortest names are still too wide for that, so it has its own. */
export const dayLabel = (ms: number, style: "narrow" | "short") => (currentLanguage() === "ml" ? ["ഞാ", "തി", "ചൊ", "ബു", "വ്യാ", "വെ", "ശ"][new Date(ms).getDay()] : dayName(ms, style));
