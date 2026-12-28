// Turns the times of cries and falls into days of the caregiver's own time zone.

export const DAYS = 7;
const HOUR_MS = 60 * 60 * 1000;
const PARTS = ["Night", "Morning", "Afternoon", "Evening"] as const; // 6 hours each, from midnight

export type Detections = {
  cries: number[];
  falls: { id: string; at: number; checked: boolean }[];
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

/** From when the report needs data: this week and the one before. The same value all day. */
export const reportStart = (now: number) => midnight(now, 2 * DAYS - 1);

export function weekReport(data: Detections, now: number) {
  const starts = Array.from({ length: DAYS }, (_, i) => midnight(now, DAYS - 1 - i));
  const ends = [...starts.slice(1), Infinity];
  const inDay = (times: number[], i: number) => times.filter((t) => t >= starts[i] && t < ends[i]).length;
  const count = (times: number[]) => {
    const perDay = starts.map((_, i) => inDay(times, i));
    return { perDay, total: perDay.reduce((a, b) => a + b, 0), before: times.filter((t) => t < starts[0]).length };
  };

  const cryParts = PARTS.map(() => 0);
  for (const t of data.cries) if (t >= starts[0]) cryParts[Math.floor(new Date(t).getHours() / 6)]++;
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

  return {
    days: starts,
    cries: count(data.cries),
    falls: count(data.falls.map((f) => f.at)),
    fallList: data.falls.filter((f) => f.at >= starts[0]),
    cryParts: PARTS.map((name, i) => ({ name, count: cryParts[i] })),
    busiest,
    offlineDays,
    fullyTracked: trackedFrom !== null && trackedFrom <= starts[0],
    trackedFrom,
  };
}

export type WeekReport = ReturnType<typeof weekReport>;

export function comparedText({ total, before }: { total: number; before: number }) {
  if (total === before) return "Same as the week before";
  return `${Math.abs(total - before)} ${total < before ? "fewer" : "more"} than the week before`;
}

export const dayName = (ms: number, style: "narrow" | "short" | "long" = "short") => new Date(ms).toLocaleDateString([], { weekday: style });
