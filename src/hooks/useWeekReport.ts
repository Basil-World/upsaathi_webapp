"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { DAYS, reportEnd, reportStart, weekReport } from "@/utils/weekReport";

/** The cries and falls of the last days, or of the report `back` reports ago; undefined while loading. */
export function useWeekReport(now: number, days = DAYS, back = 0) {
  const end = reportEnd(now, days, back);
  const data = useQuery(api.reports.detections, { since: reportStart(end, days) });
  return data && weekReport(data, end, days);
}
