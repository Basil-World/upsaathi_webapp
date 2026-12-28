"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { reportStart, weekReport } from "@/utils/weekReport";

/** This week's cries and falls; undefined while loading. */
export function useWeekReport(now: number) {
  const data = useQuery(api.reports.detections, { since: reportStart(now) });
  return data && weekReport(data, now);
}
