// Teddy GPS Geofencing, Distance Calculator, and Alarm Audio Engine

export interface GeofenceConfig {
  name: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  isActive: boolean;
  alertSoundEnabled: boolean;
  voiceAlertEnabled: boolean;
}

export interface TeddyGPSState {
  lat: number;
  lng: number;
  accuracyMeters: number;
  battery: number;
  signalStrength: "Excellent" | "Good" | "Fair" | "Poor";
  isMoving: boolean;
  lastUpdated: number;
  distanceFromCenter: number;
  isBreached: boolean;
}

export const GEOFENCE_PRESETS = [
  { name: "Apartment / Indoor", radius: 50, icon: "🏢" },
  { name: "Home & Garden", radius: 150, icon: "🏡" },
  { name: "School / Therapy", radius: 300, icon: "🏫" },
  { name: "Neighborhood Park", radius: 500, icon: "🌳" },
];

// Baseline Default (Home Anchor in Bengaluru, customizable by user)
export const DEFAULT_GEOFENCE: GeofenceConfig = {
  name: "Home Safe Zone",
  centerLat: 12.9716,
  centerLng: 77.5946,
  radiusMeters: 150,
  isActive: true,
  alertSoundEnabled: true,
  voiceAlertEnabled: true,
};

const STORAGE_KEY = "upsaathi_geofence_config";

/**
 * Calculates accurate geodesic distance between two points in meters using Haversine formula
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

export function getGeofenceConfig(): GeofenceConfig {
  if (typeof window === "undefined") return DEFAULT_GEOFENCE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_GEOFENCE));
      return DEFAULT_GEOFENCE;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_GEOFENCE;
  }
}

export function saveGeofenceConfig(config: GeofenceConfig): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

/**
 * Web Audio Synthesizer for Emergency Siren and Locator Beeps
 */
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxClass) {
      audioCtx = new AudioCtxClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

/**
 * Two-tone alternating warning siren (650Hz / 880Hz)
 */
export function playBreachSiren(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = "sawtooth";
  // Warble / pulse siren
  osc.frequency.setValueAtTime(650, now);
  osc.frequency.linearRampToValueAtTime(880, now + 0.2);
  osc.frequency.linearRampToValueAtTime(650, now + 0.4);
  osc.frequency.linearRampToValueAtTime(880, now + 0.6);
  osc.frequency.linearRampToValueAtTime(650, now + 0.8);

  gain.gain.setValueAtTime(0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.9);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.9);
}

/**
 * High-pitched locator chirp to sound the Teddy Bear buzzer
 */
export function playTeddyLocatorBuzzer(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  [1200, 1500, 1800, 2200].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + i * 0.12);
    gain.gain.setValueAtTime(0.3, now + i * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + i * 0.12);
    osc.stop(now + i * 0.12 + 0.2);
  });
}

/**
 * Spoken Voice Announcement for Safety Breach
 */
export function speakBreachAlert(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.95;
  utterance.pitch = 1.1;
  utterance.lang = "en-US";
  window.speechSynthesis.speak(utterance);
}
