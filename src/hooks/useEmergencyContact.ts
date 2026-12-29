"use client";

import { useSyncExternalStore } from "react";
import { useDemo } from "@/demo/demoMode";
import { EMPTY_CONTACT, getEmergencyContact, subscribeEmergencyContact } from "@/utils/emergencyContact";

export function useEmergencyContact() {
  const demo = useDemo(); // a demo alarm must never offer to call a real person
  const contact = useSyncExternalStore(subscribeEmergencyContact, getEmergencyContact, () => EMPTY_CONTACT);
  return demo ? EMPTY_CONTACT : contact;
}
