// The caregiver's emergency contact, used by the "Call" button on cry / fall alarms.
// Saved only on this phone (browser storage).

export type EmergencyContact = { name: string; phone: string };

export const EMPTY_CONTACT: EmergencyContact = { name: "", phone: "" };

const KEY = "upsaathi_emergency_contact";
const OLD_PROFILE_KEY = "upsaathi_teddy_safety_profile"; // earlier versions kept it in the Teddy QR profile
const CHANGE_EVENT = "upsaathi-emergency-contact";

let cachedRaw: string | null | undefined;
let cached: EmergencyContact = EMPTY_CONTACT;

function readRaw(): string | null {
  const raw = localStorage.getItem(KEY);
  if (raw) return raw;
  try {
    const old = JSON.parse(localStorage.getItem(OLD_PROFILE_KEY) || "null");
    const isOldDemo = old?.primaryContactPhone === "+91 98765 43210";
    if (old?.primaryContactPhone && !isOldDemo) {
      return JSON.stringify({ name: old.primaryContactName || "", phone: old.primaryContactPhone });
    }
  } catch {
    // ignore unreadable old data
  }
  return null;
}

export function getEmergencyContact(): EmergencyContact {
  if (typeof window === "undefined") return EMPTY_CONTACT;
  let raw: string | null;
  try {
    raw = readRaw();
  } catch {
    return EMPTY_CONTACT;
  }
  if (raw === cachedRaw) return cached;
  cachedRaw = raw;
  try {
    const p = raw ? JSON.parse(raw) : null;
    cached = p && typeof p.phone === "string" ? { name: String(p.name || ""), phone: p.phone } : EMPTY_CONTACT;
  } catch {
    cached = EMPTY_CONTACT;
  }
  return cached;
}

export function saveEmergencyContact(contact: EmergencyContact): void {
  localStorage.setItem(KEY, JSON.stringify({ name: contact.name.trim(), phone: contact.phone.trim() }));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeEmergencyContact(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;
