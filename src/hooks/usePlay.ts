"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { dayStart, type PlayRecord } from "@/utils/playStats";

/** Results of the last four weeks, newest first; undefined while loading. */
export function usePlayRecords(now: number): PlayRecord[] | undefined {
  return useQuery(api.play.recent, { since: dayStart(now, 27) });
}

/** Saves a result without making the child wait. While offline it is sent once the phone reconnects. */
export function useSaveResult() {
  const record = useMutation(api.play.record);
  return (result: Omit<PlayRecord, "id" | "at">) => void record(result).catch(console.error);
}
