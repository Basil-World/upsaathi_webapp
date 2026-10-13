"use client";

import { useSyncExternalStore } from "react";
import { EMPTY_CONTACT, getEmergencyContact, subscribeEmergencyContact } from "@/utils/emergencyContact";

export function useEmergencyContact() {
  return useSyncExternalStore(subscribeEmergencyContact, getEmergencyContact, () => EMPTY_CONTACT);
}
