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

export const DEFAULT_SAFETY_PROFILE: TeddySafetyProfile = {
  childName: "Aarav Sharma",
  nickname: "Aaru",
  bloodGroup: "O+",
  primaryContactName: "Priya Sharma",
  primaryContactPhone: "+91 98765 43210",
  primaryRelationship: "Mother",
  secondaryContactName: "Rahul Sharma",
  secondaryContactPhone: "+91 98765 43211",
  secondaryRelationship: "Father",
  homeAddress: "Flat 402, Green Meadows, 12th Main, Indiranagar, Bengaluru",
  weaknesses: [
    "Non-verbal / Speech delayed",
    "Sensitive to sirens & loud sounds",
    "Severe peanut allergy",
  ],
  customWeaknessText: "Comforted by soft music and his companion teddy.",
  soothingInstructions:
    "Aarav gets overwhelmed in crowded spaces. Speak in a gentle, low voice. Do not take away his teddy bear, as it provides sensory comfort.",
  doctorHospitalInfo: "Dr. K. Mehta (Rainbow Children's Clinic) - +91 98450 11223",
  updatedAt: Date.now(),
};

const STORAGE_KEY = "upsaathi_teddy_safety_profile";

export function getSafetyProfile(): TeddySafetyProfile {
  if (typeof window === "undefined") return DEFAULT_SAFETY_PROFILE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_SAFETY_PROFILE));
      return DEFAULT_SAFETY_PROFILE;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_SAFETY_PROFILE;
  }
}

export function saveSafetyProfile(profile: TeddySafetyProfile): void {
  if (typeof window === "undefined") return;
  const updated = { ...profile, updatedAt: Date.now() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
}

/**
 * Compactly encodes safety profile for QR Code URL so any phone camera
 * opens the safety card with all vital info even without app/account login!
 */
export function encodeProfileToUrl(profile: TeddySafetyProfile, baseUrl?: string): string {
  const host =
    baseUrl ||
    (typeof window !== "undefined" ? window.location.origin : "http://localhost:3000");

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
