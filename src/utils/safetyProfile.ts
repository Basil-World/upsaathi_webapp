import LZString from "lz-string";

// Teddy Belly Emergency Profile Data Model & Safe URL Codec

export interface TeddySafetyProfile {
  childName: string;
  nickname?: string;
  bloodGroup: string;
  primaryContactName: string;
  primaryContactPhone: string;
  primaryRelationship: string;
  secondaryContactName?: string;
  secondaryContactPhone?: string;
  secondaryRelationship?: string;
  homeAddress: string;
  weaknesses: string[];
  customWeaknessText?: string;
  soothingInstructions: string;
  doctorHospitalInfo?: string;
  updatedAt: number;
}

export const COMMON_WEAKNESS_PRESETS = [
  "Non-verbal / Speech delayed",
  "Sensitive to sirens & loud sounds",
  "Sensitive to bright lights",
  "Autism spectrum / Sensory needs",
  "Severe peanut allergy",
  "Diabetic (Requires insulin monitoring)",
  "Asthmatic (Carries inhaler)",
  "May wander if overwhelmed",
  "Requires calm & soft voice",
  "Wears hearing aids",
];

export const BLOOD_GROUPS = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-", "Unknown"];

export const EMPTY_SAFETY_PROFILE: TeddySafetyProfile = {
  childName: "",
  bloodGroup: "Unknown",
  primaryContactName: "",
  primaryContactPhone: "",
  primaryRelationship: "",
  homeAddress: "",
  weaknesses: [],
  soothingInstructions: "",
  updatedAt: 0,
};

const STORAGE_KEY = "upsaathi_teddy_safety_profile";
const CHANGE_EVENT = "upsaathi-safety-profile";

// Earlier versions saved a made-up demo profile on first visit. Treat it as empty.
const isOldDemoProfile = (p: Partial<TeddySafetyProfile>) =>
  p.childName === "Aarav Sharma" && p.primaryContactPhone === "+91 98765 43210";

let cachedRaw: string | null | undefined;
let cachedProfile: TeddySafetyProfile = EMPTY_SAFETY_PROFILE;

/** The parent's saved profile, or EMPTY_SAFETY_PROFILE. Stable object between changes. */
export function getSafetyProfile(): TeddySafetyProfile {
  if (typeof window === "undefined") return EMPTY_SAFETY_PROFILE;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY_SAFETY_PROFILE;
  }
  if (raw === cachedRaw) return cachedProfile;
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<TeddySafetyProfile>) : null;
    cachedProfile = parsed && !isOldDemoProfile(parsed) ? { ...EMPTY_SAFETY_PROFILE, ...parsed } : EMPTY_SAFETY_PROFILE;
  } catch {
    cachedProfile = EMPTY_SAFETY_PROFILE;
  }
  return cachedProfile;
}

export function saveSafetyProfile(profile: TeddySafetyProfile): void {
  if (typeof window === "undefined") return;
  const updated = { ...profile, updatedAt: Date.now() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** For useSyncExternalStore: re-read when this or another tab saves the profile. */
export function subscribeSafetyProfile(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const hasEmergencyContact = (p: TeddySafetyProfile) => p.primaryContactPhone.trim().length > 0;

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * Compactly encodes safety profile for QR Code URL so any phone camera
 * opens the safety card with all vital info even without app/account login!
 */
export function encodeProfileToUrl(profile: TeddySafetyProfile, baseUrl?: string): string {
  const host =
    baseUrl ||
    (typeof window !== "undefined" ? window.location.origin : "");

  const compactPayload = {
    n: profile.childName,
    nn: profile.nickname,
    bg: profile.bloodGroup,
    p1n: profile.primaryContactName,
    p1p: profile.primaryContactPhone,
    p1r: profile.primaryRelationship,
    p2n: profile.secondaryContactName,
    p2p: profile.secondaryContactPhone,
    p2r: profile.secondaryRelationship,
    addr: profile.homeAddress,
    w: profile.weaknesses,
    cw: profile.customWeaknessText,
    sooth: profile.soothingInstructions,
    doc: profile.doctorHospitalInfo,
  };

  try {
    const jsonStr = JSON.stringify(compactPayload);
    // Use LZ-based URI compression to fit reliably within QR code limits
    const compressed = LZString.compressToEncodedURIComponent(jsonStr);
    return `${host}/safety-card?z=${compressed}`;
  } catch {
    return `${host}/safety-card`;
  }
}

/**
 * Decodes the compact payload from QR query string ?z=... or legacy ?d=...
 */
export function decodeProfileFromQuery(encoded: string, isCompressed = false): TeddySafetyProfile | null {
  try {
    let jsonStr = "";
    if (isCompressed) {
      const decompressed = LZString.decompressFromEncodedURIComponent(encoded);
      if (!decompressed) return null;
      jsonStr = decompressed;
    } else {
      // Check if it looks like LZString compressed or fallback to base64
      try {
        jsonStr = decodeURIComponent(atob(decodeURIComponent(encoded)));
      } catch {
        const decompressed = LZString.decompressFromEncodedURIComponent(encoded);
        if (decompressed) {
          jsonStr = decompressed;
        } else {
          return null;
        }
      }
    }

    const c = JSON.parse(jsonStr);

    return {
      childName: c.n || "Unknown Child",
      nickname: c.nn || "",
      bloodGroup: c.bg || "Unknown",
      primaryContactName: c.p1n || "Emergency Contact",
      primaryContactPhone: c.p1p || "",
      primaryRelationship: c.p1r || "Parent",
      secondaryContactName: c.p2n || "",
      secondaryContactPhone: c.p2p || "",
      secondaryRelationship: c.p2r || "Contact",
      homeAddress: c.addr || "Not specified",
      weaknesses: Array.isArray(c.w) ? c.w : [],
      customWeaknessText: c.cw || "",
      soothingInstructions: c.sooth || "Please keep the child safe and contact the parents immediately.",
      doctorHospitalInfo: c.doc || "",
      updatedAt: Date.now(),
    };
  } catch {
    return null;
  }
}
