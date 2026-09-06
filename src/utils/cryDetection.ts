// Teddy Cry Detection & Auto-Soothing Web Audio Synthesizer Engine

export type CrySensitivity = "high" | "medium" | "low";
export type SoothingTrackType = "lullaby" | "heartbeat" | "rain" | "voice";

export interface DistressEvent {
  id: string;
  timestamp: number;
  intensity: "Mild" | "Moderate" | "Severe";
  decibelLevel: number;
  durationSeconds: number;
  trackPlayed: string;
  resolved: boolean;
  triggerSource: "acoustic_mic" | "simulation";
}

export interface CryDetectorSettings {
  sensitivity: CrySensitivity;
  selectedTrack: SoothingTrackType;
  volume: number; // 0.1 to 1.0
  autoShutoffMinutes: number; // 2, 5, 10
  alertCaregiverAudio: boolean;
  alertCaregiverVoice: boolean;
  autoPlaySoothing: boolean;
}

export interface AudioAnalysisFrame {
  volumePercent: number;
  cryBandEnergy: number;
  pitchFrequencyHz: number;
  isCryPatternMatched: boolean;
}

export const SOOTHING_TRACKS: {
  id: SoothingTrackType;
  title: string;
  subtitle: string;
  icon: string;
  color: string;
  description: string;
}[] = [
  {
    id: "lullaby",
    title: "Music Box Lullaby",
    subtitle: "Brahms' Calming Chimes",
    icon: "🎵",
    color: "from-amber-400 to-orange-500",
    description: "Gentle celesta & bell tones playing classic soothing bedtime notes.",
  },
  {
    id: "heartbeat",
    title: "Maternal Heartbeat",
    subtitle: "60 BPM Rhythmic Pulse",
    icon: "💓",
    color: "from-rose-400 to-pink-600",
    description: "Warm, low-frequency rhythmic lub-dub pulses proven to ground sensory overload.",
  },
  {
    id: "rain",
    title: "Gentle Raindrop Hum",
    subtitle: "Soft Pink Noise Ambiance",
    icon: "🌧️",
    color: "from-sky-400 to-blue-600",
    description: "Relaxing filtered rainfall soundscape masking startling noises.",
  },
  {
    id: "voice",
    title: "Caregiver Comfort Voice",
    subtitle: "Teddy Reassurance",
    icon: "🗣️",
    color: "from-emerald-400 to-teal-600",
    description: "Warm spoken words reminding the child they are safe, loved, and heard.",
  },
];

export const SENSITIVITY_THRESHOLDS: Record<
  CrySensitivity,
  { volumeThreshold: number; cryBandEnergyMin: number; sustainMsRequired: number }
> = {
  high: { volumeThreshold: 35, cryBandEnergyMin: 35, sustainMsRequired: 1000 },
  medium: { volumeThreshold: 50, cryBandEnergyMin: 45, sustainMsRequired: 1400 },
  low: { volumeThreshold: 68, cryBandEnergyMin: 60, sustainMsRequired: 2000 },
};

export const DEFAULT_SETTINGS: CryDetectorSettings = {
  sensitivity: "medium",
  selectedTrack: "lullaby",
  volume: 0.7,
  autoShutoffMinutes: 5,
  alertCaregiverAudio: true,
  alertCaregiverVoice: true,
  autoPlaySoothing: true,
};

const SETTINGS_KEY = "upsaathi_cry_settings";
const HISTORY_KEY = "upsaathi_cry_history";

// ----------------------------------------------------
// Local Storage Helpers
// ----------------------------------------------------
export function getCryDetectorSettings(): CryDetectorSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
      return DEFAULT_SETTINGS;
    }
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveCryDetectorSettings(settings: CryDetectorSettings): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getDistressHistory(): DistressEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) {
      const sampleEvents: DistressEvent[] = [
        {
          id: "ev-sample-1",
          timestamp: Date.now() - 3600000 * 3,
          intensity: "Moderate",
          decibelLevel: 68,
          durationSeconds: 45,
          trackPlayed: "Music Box Lullaby",
          resolved: true,
          triggerSource: "acoustic_mic",
        },
        {
          id: "ev-sample-2",
          timestamp: Date.now() - 3600000 * 22,
          intensity: "Mild",
          decibelLevel: 54,
          durationSeconds: 30,
          trackPlayed: "Maternal Heartbeat",
          resolved: true,
          triggerSource: "simulation",
        },
      ];
      localStorage.setItem(HISTORY_KEY, JSON.stringify(sampleEvents));
      return sampleEvents;
    }
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export function logDistressEvent(event: DistressEvent): void {
  if (typeof window === "undefined") return;
  try {
    const list = getDistressHistory();
    const updated = [event, ...list].slice(0, 30);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error("Failed to log distress event", err);
  }
}

export function clearDistressHistory(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(HISTORY_KEY);
}

// ----------------------------------------------------
// Web Audio Global Context & Sound Synthesizer
// ----------------------------------------------------
let audioCtx: AudioContext | null = null;
let activeLoopNodes: { stop: () => void }[] = [];
let activeTrackName: SoothingTrackType | null = null;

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
 * Cleanly stops any active soothing track synthesizer
 */
export function stopSoothingSound(): void {
  activeLoopNodes.forEach((node) => {
    try {
      node.stop();
    } catch {
      // ignore already stopped
    }
  });
  activeLoopNodes = [];
  activeTrackName = null;

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function isSoothingSoundPlaying(): boolean {
  return activeLoopNodes.length > 0;
}

export function getActiveSoothingTrack(): SoothingTrackType | null {
  return activeTrackName;
}

/**
 * 1. Gentle Music Box Lullaby (Brahms' Lullaby theme on Celesta tones)
 */
export function playLullabySound(volume = 0.7): void {
  stopSoothingSound();
  const ctx = getAudioContext();
  if (!ctx) return;

  activeTrackName = "lullaby";
  let isCancelled = false;

  // Brahms' lullaby melody note frequencies (in Hz) and durations (in beats)
  const notes: [number, number][] = [
    [311.13, 0.75], // Eb4
    [311.13, 0.75], // Eb4
    [392.0, 1.5],   // G4
    [311.13, 0.75], // Eb4
    [311.13, 0.75], // Eb4
    [392.0, 1.5],   // G4
    [311.13, 0.5],  // Eb4
    [392.0, 0.5],   // G4
    [466.16, 1.0],  // Bb4
    [415.3, 1.0],   // Ab4
    [349.23, 1.5],  // F4
    [293.66, 0.5],  // D4
    [349.23, 0.5],  // F4
    [392.0, 1.0],   // G4
    [349.23, 1.0],  // F4
    [311.13, 2.0],  // Eb4 (rest/pause)
  ];

  const tempo = 0.7; // seconds per beat

  function scheduleMelodyLoop(startTime: number) {
    if (isCancelled) return;
    let currTime = startTime;

    notes.forEach(([freq, beats]) => {
      const osc = ctx!.createOscillator();
      const overtone = ctx!.createOscillator();
      const noteGain = ctx!.createGain();
      const masterGain = ctx!.createGain();

      // Celesta / music box bell character
      osc.type = "sine";
      overtone.type = "sine";
      osc.frequency.setValueAtTime(freq, currTime);
      overtone.frequency.setValueAtTime(freq * 2.76, currTime); // Inharmonic bell overtone

      masterGain.gain.setValueAtTime(volume * 0.25, currTime);

      // Bell envelope (instant attack, gentle chime decay)
      noteGain.gain.setValueAtTime(0, currTime);
      noteGain.gain.linearRampToValueAtTime(0.8, currTime + 0.02);
      noteGain.gain.exponentialRampToValueAtTime(0.001, currTime + beats * tempo + 0.6);

      osc.connect(noteGain);
      overtone.connect(noteGain);
      noteGain.connect(masterGain);
      masterGain.connect(ctx!.destination);

      osc.start(currTime);
      overtone.start(currTime);
      osc.stop(currTime + beats * tempo + 0.8);
      overtone.stop(currTime + beats * tempo + 0.8);

      currTime += beats * tempo;
    });

    const loopDuration = currTime - startTime;
    const timerId = setTimeout(() => {
      if (!isCancelled && ctx) {
        scheduleMelodyLoop(ctx.currentTime);
      }
    }, (loopDuration - 0.1) * 1000);

    activeLoopNodes.push({
      stop: () => {
        clearTimeout(timerId);
      },
    });
  }

  scheduleMelodyLoop(ctx.currentTime + 0.05);

  activeLoopNodes.push({
    stop: () => {
      isCancelled = true;
    },
  });
}

/**
 * 2. Maternal Heartbeat (60 BPM rhythmic low-frequency lub-dub)
 */
export function playHeartbeatSound(volume = 0.7): void {
  stopSoothingSound();
  const ctx = getAudioContext();
  if (!ctx) return;

  activeTrackName = "heartbeat";
  let isCancelled = false;

  function pulseBeat(time: number, isDub = false) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = "sine";
    const startFreq = isDub ? 55 : 68;
    const endFreq = isDub ? 38 : 46;
    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + 0.12);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(110, time);

    const peakGain = (isDub ? 0.35 : 0.5) * volume;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.2);
  }

  function runHeartbeatLoop() {
    if (isCancelled || !ctx) return;
    const now = ctx.currentTime;
    // Lub
    pulseBeat(now, false);
    // Dub (0.16s later)
    pulseBeat(now + 0.16, true);

    const timerId = setTimeout(() => {
      runHeartbeatLoop();
    }, 1000); // 60 BPM

    activeLoopNodes.push({
      stop: () => {
        clearTimeout(timerId);
      },
    });
  }

  runHeartbeatLoop();

  activeLoopNodes.push({
    stop: () => {
      isCancelled = true;
    },
  });
}

/**
 * 3. Gentle Pink / Brownian Rain Noise Ambiance
 */
export function playRainSound(volume = 0.7): void {
  stopSoothingSound();
  const ctx = getAudioContext();
  if (!ctx) return;

  activeTrackName = "rain";

  // Create 3 seconds of looping pink noise buffer
  const bufferSize = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
    b6 = white * 0.115926;
  }

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = buffer;
  noiseSource.loop = true;

  // Bandpass filter to make it sound like gentle rain outside the window
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = "bandpass";
  bandpass.frequency.setValueAtTime(650, ctx.currentTime);
  bandpass.Q.setValueAtTime(0.8, ctx.currentTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume * 0.38, ctx.currentTime);

  noiseSource.connect(bandpass);
  bandpass.connect(gain);
  gain.connect(ctx.destination);

  noiseSource.start();

  activeLoopNodes.push({
    stop: () => {
      try {
        noiseSource.stop();
        noiseSource.disconnect();
      } catch {
        // ignore
      }
    },
  });
}

/**
 * 4. Caregiver Voice Comfort Reassurance (Spoken using SpeechSynthesis)
 */
export function playCaregiverVoiceReassurance(childName = "sweetie"): void {
  stopSoothingSound();
  activeTrackName = "voice";

  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();

  const reassurancePhrases = [
    `Shh, it's okay ${childName}. Upsaathi is right here with you. You are completely safe. Take a deep, gentle breath with me.`,
    `I hear you, ${childName}. Everything is alright. You are loved, you are safe, and I am right beside you. Relax your shoulders.`,
    `Soft and calm, sweet child. Breathe in peace, let out any worry. Your teddy is hugging you warmly.`,
  ];

  const phrase = reassurancePhrases[Math.floor(Math.random() * reassurancePhrases.length)];
  const utterance = new SpeechSynthesisUtterance(phrase);
  utterance.rate = 0.85; // Calming, slow tempo
  utterance.pitch = 1.05; // Warm, gentle caregiver pitch
  utterance.lang = "en-US";

  window.speechSynthesis.speak(utterance);

  activeLoopNodes.push({
    stop: () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
  });
}

/**
 * Plays the selected soothing track by ID
 */
export function playSoothingTrack(trackId: SoothingTrackType, volume = 0.7): void {
  switch (trackId) {
    case "lullaby":
      playLullabySound(volume);
      break;
    case "heartbeat":
      playHeartbeatSound(volume);
      break;
    case "rain":
      playRainSound(volume);
      break;
    case "voice":
      playCaregiverVoiceReassurance();
      break;
  }
}

/**
 * Caregiver App Urgent Alert Chime + Spoken Voice
 */
export function playDistressAlertNotification(playVoice = true): void {
  const ctx = getAudioContext();
  if (ctx) {
    const now = ctx.currentTime;
    // Pleasant dual chime ping
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.15);
      gain.gain.setValueAtTime(0.3, now + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.15);
      osc.stop(now + i * 0.15 + 0.4);
    });
  }

  if (playVoice && typeof window !== "undefined" && "speechSynthesis" in window) {
    setTimeout(() => {
      const utterance = new SpeechSynthesisUtterance("Alert. Cry detected from Teddy. Auto-soothing activated.");
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.lang = "en-US";
      window.speechSynthesis.speak(utterance);
    }, 400);
  }
}

// ----------------------------------------------------
// Real-Time Acoustic Microphone Analyzer
// ----------------------------------------------------
let micStream: MediaStream | null = null;
let micSource: MediaStreamAudioSourceNode | null = null;
let micAnalyser: AnalyserNode | null = null;
let micAnimationId: number | null = null;
let sustainStartTime: number | null = null;

export async function startMicrophoneCryDetection(
  settings: CryDetectorSettings,
  onFrame: (frame: AudioAnalysisFrame) => void,
  onCryTriggered: (intensity: "Mild" | "Moderate" | "Severe", decibels: number) => void
): Promise<boolean> {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return false;
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    micStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    micSource = ctx.createMediaStreamSource(micStream);
    micAnalyser = ctx.createAnalyser();
    micAnalyser.fftSize = 1024;
    micAnalyser.smoothingTimeConstant = 0.65;
    micSource.connect(micAnalyser);

    const bufferLength = micAnalyser.frequencyBinCount;
    const timeData = new Uint8Array(bufferLength);
    const freqData = new Uint8Array(bufferLength);
    const sampleRate = ctx.sampleRate;
    const nyquist = sampleRate / 2;
    const binWidth = nyquist / bufferLength;

    // Cry frequency band: 450Hz to 1250Hz
    const minBin = Math.floor(450 / binWidth);
    const maxBin = Math.min(bufferLength - 1, Math.ceil(1250 / binWidth));

    const thresholdConfig = SENSITIVITY_THRESHOLDS[settings.sensitivity];

    function analyzeLoop() {
      if (!micAnalyser) return;

      micAnalyser.getByteTimeDomainData(timeData);
      micAnalyser.getByteFrequencyData(freqData);

      // 1. RMS Volume Calculation
      let sumSquares = 0;
      for (let i = 0; i < bufferLength; i++) {
        const val = (timeData[i] - 128) / 128;
        sumSquares += val * val;
      }
      const rms = Math.sqrt(sumSquares / bufferLength);
      const volumePercent = Math.min(100, Math.round(rms * 280));

      // 2. Frequency Cry Band Energy Calculation
      let bandSum = 0;
      let totalEnergy = 0;
      let peakEnergy = 0;
      let peakBin = 0;

      for (let i = 0; i < bufferLength; i++) {
        const energy = freqData[i];
        totalEnergy += energy;
        if (i >= minBin && i <= maxBin) {
          bandSum += energy;
        }
        if (energy > peakEnergy) {
          peakEnergy = energy;
          peakBin = i;
        }
      }

      const cryBandEnergy =
        totalEnergy > 0 ? Math.round((bandSum / Math.max(1, totalEnergy)) * 100) : 0;
      const pitchFrequencyHz = Math.round(peakBin * binWidth);

      // 3. Cry Pattern Condition: Sustained volume + energy in infant distress frequency band
      const isOverThreshold =
        volumePercent >= thresholdConfig.volumeThreshold &&
        cryBandEnergy >= thresholdConfig.cryBandEnergyMin;

      const now = Date.now();
      let isCryPatternMatched = false;

      if (isOverThreshold) {
        if (!sustainStartTime) {
          sustainStartTime = now;
        } else if (now - sustainStartTime >= thresholdConfig.sustainMsRequired) {
          isCryPatternMatched = true;
          // Determine intensity
          const intensity: "Mild" | "Moderate" | "Severe" =
            volumePercent > 75 ? "Severe" : volumePercent > 55 ? "Moderate" : "Mild";

          onCryTriggered(intensity, volumePercent);
          sustainStartTime = now + 4000; // Debounce so it doesn't trigger 60 times a second
        }
      } else {
        if (sustainStartTime && now - sustainStartTime > 600) {
          sustainStartTime = null;
        }
      }

      onFrame({
        volumePercent,
        cryBandEnergy,
        pitchFrequencyHz,
        isCryPatternMatched,
      });

      micAnimationId = requestAnimationFrame(analyzeLoop);
    }

    analyzeLoop();
    return true;
  } catch (err) {
    console.error("Microphone access failed for cry detection", err);
    return false;
  }
}

export function stopMicrophoneCryDetection(): void {
  if (micAnimationId) {
    cancelAnimationFrame(micAnimationId);
    micAnimationId = null;
  }
  if (micSource) {
    try {
      micSource.disconnect();
    } catch {
      // ignore
    }
    micSource = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((track) => track.stop());
    micStream = null;
  }
  micAnalyser = null;
  sustainStartTime = null;
}
