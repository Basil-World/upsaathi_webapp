import { describe, expect, test } from "vitest";
import { comparedText, perWeek, reportEnd, reportStart, weekReport, type Detections } from "./weekReport";

const HOUR = 60 * 60 * 1000;
const at = (day: number, hour: number, minute = 0) => new Date(2026, 9, day, hour, minute).getTime();
const NOW = at(14, 15); // Wednesday afternoon
const EMPTY: Detections = { cries: [], falls: [], onlineHours: [], trackedFrom: null };
// The backend's hours are UTC hours, which start at half past in India
const utcHour = (ms: number) => Math.floor(ms / HOUR) * HOUR;
const hoursBetween = (from: number, to: number) => Array.from({ length: Math.round((to - from) / HOUR) }, (_, i) => utcHour(from) + i * HOUR);

describe("weekReport", () => {
  test("counts today and the six days before it, split at local midnight", () => {
    const r = weekReport({ ...EMPTY, cries: [at(14, 0), at(13, 23, 59), at(8, 0), at(7, 23, 59), new Date(2026, 8, 30, 23, 59).getTime()] }, NOW);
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

  test("covers longer periods, with a number for each week", () => {
    const r = weekReport({ ...EMPTY, cries: [at(14, 0), at(8, 0), at(7, 23)] }, NOW, 28);
    expect(r.days).toHaveLength(28);
    expect(perWeek(r.cries.perDay)).toEqual([0, 0, 1, 2]);
    expect(reportStart(NOW, 28)).toBe(new Date(2026, 7, 20).getTime());
    expect(comparedText({ total: 1, before: 0 }, "the 4 weeks before")).toBe("1 more than the 4 weeks before");
  });

  test("a day is split into 3 hours each, and compared with yesterday only up to this time", () => {
    const r = weekReport({ ...EMPTY, cries: [at(14, 1), at(14, 14), at(13, 14), at(13, 16)], trackedFrom: at(13, 0) }, NOW, 1);
    expect(r.cryHours).toEqual([1, 0, 0, 0, 1, 0, 0, 0]);
    expect(r.cries).toEqual({ perDay: [2], total: 2, before: 1 });
    expect(r.comparable).toBe(true);
  });

  test("an earlier report ends at midnight and leaves out what came later", () => {
    const yesterday = reportEnd(NOW, 1, 1);
    expect(yesterday).toBe(at(14, 0) - 1);
    const cries = [at(14, 0), at(13, 23, 59), at(12, 5)];
    expect(weekReport({ ...EMPTY, cries }, yesterday, 1).cries).toEqual({ perDay: [1], total: 1, before: 1 });
    expect(weekReport({ ...EMPTY, cries: [at(8, 0), at(7, 23)] }, reportEnd(NOW, 7, 1)).cries.total).toBe(1);
    expect(reportEnd(NOW, 7, 0)).toBe(NOW);
  });

  test("counts why the child cried, most common first, and false alarms, only in the period", () => {
    const reasons = [{ at: at(14, 1), outcome: "tired" }, { at: at(13, 1), outcome: "hungry", note: "late lunch" }, { at: at(12, 1), outcome: "hungry" }, { at: at(1, 1), outcome: "tired" }];
    const r = weekReport({ ...EMPTY, reasons, falseAlarms: [{ at: at(14, 2), type: "cry_detection" }, { at: at(2, 2), type: "cry_detection" }] }, NOW);
    expect(r.reasons).toEqual([{ outcome: "hungry", count: 2 }, { outcome: "tired", count: 1 }]);
    expect(r.notes).toHaveLength(1);
    expect(r.falseAlarms).toBe(1);
  });

  test("compares only when the teddy was recorded in the earlier weeks too", () => {
    const from = (d: number) => weekReport({ ...EMPTY, trackedFrom: at(d, 0) }, NOW).comparable;
    expect([from(1), from(5)]).toEqual([true, false]);
    expect(weekReport(EMPTY, NOW).comparable).toBe(false);
    expect(comparedText({ total: 5, before: 0 }, "the week before", false)).toBe("Nothing earlier to compare yet");
  });

  test("compares with the week before in words", () => {
    expect(comparedText({ total: 2, before: 5 })).toBe("3 fewer than the week before");
    expect(comparedText({ total: 5, before: 2 })).toBe("3 more than the week before");
    expect(comparedText({ total: 0, before: 0 })).toBe("Same as the week before");
  });
});
