"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_SAFETY_PROFILE, getSafetyProfile, subscribeSafetyProfile } from "@/utils/safetyProfile";

/** The parent's saved child/emergency profile (browser storage). */
export function useSafetyProfile() {
  return useSyncExternalStore(subscribeSafetyProfile, getSafetyProfile, () => EMPTY_SAFETY_PROFILE);
}
