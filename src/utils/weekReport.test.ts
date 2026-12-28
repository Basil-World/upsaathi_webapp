import { describe, expect, test } from "vitest";
import { comparedText, reportStart, weekReport, type Detections } from "./weekReport";

const HOUR = 60 * 60 * 1000;
const at = (day: number, hour: number, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();
const NOW = at(14, 15); // Wednesday afternoon
const EMPTY: Detections = { cries: [], falls: [], onlineHours: [], trackedFrom: null };
// The backend's hours are UTC hours, which start at half past in India
const utcHour = (ms: number) => Math.floor(ms / HOUR) * HOUR;
const hoursBetween = (from: number, to: number) => Array.from({ length: Math.round((to - from) / HOUR) }, (_, i) => utcHour(from) + i * HOUR);

describe("weekReport", () => {
  test("counts today and the six days before it, split at local midnight", () => {
    const r = weekReport({ ...EMPTY, cries: [at(14, 0), at(13, 23, 59), at(8, 0), at(7, 23, 59)] }, NOW);
    expect(r.days).toHaveLength(7);
    expect(r.cries).toEqual({ perDay: [1, 0, 0, 0, 0, 1, 1], total: 3, before: 1 });
    expect(reportStart(NOW)).toBe(at(1, 0));
  });

  test("names the part of the day only when one clearly has the most cries", () => {
    const evening = [at(13, 19), at(12, 20), at(11, 21), at(11, 9)];
    expect(weekReport({ ...EMPTY, cries: evening }, NOW).busiest).toBe("Evening");
    expect(weekReport({ ...EMPTY, cries: [at(13, 19), at(12, 9), at(11, 19), at(11, 9)] }, NOW).busiest).toBeNull();
    expect(weekReport({ ...EMPTY, cries: [at(13, 19)] }, NOW).busiest).toBeNull();
  });

  test("reports days the teddy was offline, but not time before the app recorded it", () => {
    const trackedFrom = utcHour(at(12, 0));
    const online = [...hoursBetween(at(12, 0), at(13, 0)), ...hoursBetween(at(13, 0), at(13, 18)), ...hoursBetween(at(14, 0), NOW)];
    const r = weekReport({ ...EMPTY, onlineHours: online, trackedFrom }, NOW);
    expect(r.offlineDays).toEqual([at(13, 0)]);
    expect(r.fullyTracked).toBe(false);
    expect(weekReport(EMPTY, NOW).offlineDays).toEqual([]);
  });

  test("compares with the week before in words", () => {
    expect(comparedText({ total: 2, before: 5 })).toBe("3 fewer than the week before");
    expect(comparedText({ total: 5, before: 2 })).toBe("3 more than the week before");
    expect(comparedText({ total: 0, before: 0 })).toBe("Same as the week before");
  });
});
