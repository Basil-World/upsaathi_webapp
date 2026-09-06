// Speech Analysis, Pronunciation Accuracy Scorer, and Gamified Audio Synthesizer

export interface DiffPart {
  text: string;
  status: "matched" | "missed" | "extra";
}

export interface AnalysisResult {
  score: number; // 0 to 100
  isPassed: boolean; // true if score >= 68%
  stars: 1 | 2 | 3;
  feedback: string;
  matchedWords: string[];
  missedWords: string[];
  diffParts: DiffPart[];
}

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Standard Levenshtein Distance implementation
 */
export function levenshteinDistance(s1: string, s2: string): number {
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }

  return dp[m][n];
}

/**
 * Analyzes spoken user transcription against the target word/phrase with strict cross-matching
 */
export function analyzeSpeech(spokenText: string, targetText: string): AnalysisResult {
  const cleanSpoken = normalizeText(spokenText);
  const cleanTarget = normalizeText(targetText);

  if (!cleanSpoken) {
    return {
      score: 0,
      isPassed: false,
      stars: 1,
      feedback: "We didn't hear anything clearly. Tap Speak and pronounce the word!",
      matchedWords: [],
      missedWords: cleanTarget.split(" "),
      diffParts: cleanTarget.split(" ").map((w) => ({ text: w, status: "missed" })),
    };
  }

  // Exact match
  if (cleanSpoken === cleanTarget) {
    return {
      score: 100,
      isPassed: true,
      stars: 3,
      feedback: "Flawless pronunciation! Crystal clear articulation! 🌟",
      matchedWords: cleanTarget.split(" "),
      missedWords: [],
      diffParts: cleanTarget.split(" ").map((w) => ({ text: w, status: "matched" })),
    };
  }

  const targetWords = cleanTarget.split(" ").filter(Boolean);
  const spokenWords = cleanSpoken.split(" ").filter(Boolean);

  const matchedWords: string[] = [];
  const missedWords: string[] = [];
  const diffParts: DiffPart[] = [];

  // Word-level token match with phonetic/typo allowance
  targetWords.forEach((tw) => {
    // Check if directly present
    if (spokenWords.includes(tw)) {
      matchedWords.push(tw);
      diffParts.push({ text: tw, status: "matched" });
    } else {
      // Find closest token
      let bestDist = 999;
      spokenWords.forEach((sw) => {
        const d = levenshteinDistance(tw, sw);
        if (d < bestDist) bestDist = d;
      });

      // Strict tolerance: only 1 char difference if length >= 4, 0 if length <= 3
      const allowedTolerance = tw.length > 4 ? 1 : 0;
      if (bestDist <= allowedTolerance) {
        matchedWords.push(tw);
        diffParts.push({ text: tw, status: "matched" });
      } else {
        missedWords.push(tw);
        diffParts.push({ text: tw, status: "missed" });
      }
    }
  });

  // Calculate full string similarity using Levenshtein distance
  const maxLen = Math.max(cleanTarget.length, cleanSpoken.length);
  const totalDist = levenshteinDistance(cleanTarget, cleanSpoken);
  const rawSimilarity = Math.max(0, 1 - totalDist / maxLen);

  // Token match ratio
  const tokenRatio = targetWords.length > 0 ? matchedWords.length / targetWords.length : 0;

  // If no words matched at all, the score is strictly based on raw character similarity without floor
  let score: number;
  if (matchedWords.length === 0) {
    score = Math.round(rawSimilarity * 50); // Heavily penalized for non-matching words
  } else {
    score = Math.round((rawSimilarity * 0.4 + tokenRatio * 0.6) * 100);
  }
  score = Math.min(100, Math.max(0, score));

  // Determine pass threshold
  const isPassed = score >= 68;

  let stars: 1 | 2 | 3 = 1;
  let feedback = `Incorrect match. Detected "${spokenText}", but expected "${targetText}". Listen to the model and try again!`;

  if (score >= 88) {
    stars = 3;
    feedback = "Fantastic articulation! You nailed it! 🌟";
  } else if (score >= 68) {
    stars = 2;
    feedback = "Good articulation! Very close to the reference model! 👍";
  }

  return {
    score,
    isPassed,
    stars,
    feedback,
    matchedWords,
    missedWords,
    diffParts,
  };
}

/**
 * High-quality Reference TTS Audio Output
 */
export function speakReference(text: string, onEnd?: () => void, rate = 0.82): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    if (onEnd) onEnd();
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = rate; // slower for speech therapy clarity
  utterance.pitch = 1.05;
  utterance.lang = "en-US";

  const voices = window.speechSynthesis.getVoices();
  const naturalVoice = voices.find(
    (v) => v.lang.startsWith("en") && (v.name.includes("Natural") || v.name.includes("Google") || v.name.includes("Samantha"))
  );
  if (naturalVoice) utterance.voice = naturalVoice;

  if (onEnd) {
    utterance.onend = () => {
      onEnd();
    };
    utterance.onerror = () => {
      onEnd();
    };
  }

  window.speechSynthesis.speak(utterance);
}

/**
 * Web Audio API Gamification Chimes (Zero external sound files required)
 */
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioCtxClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxClass) {
      audioCtx = new AudioCtxClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

export function playSoundFX(type: "chime" | "star" | "complete" | "pop" | "gentle" | "wrong"): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (type === "pop") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  } else if (type === "star") {
    [659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.25, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.35);
    });
  } else if (type === "chime") {
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.25, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.4);
    });
  } else if (type === "complete") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.3, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.5);
    });
  } else if (type === "wrong") {
    // Distinct gentle 'try again' buzzer tone (descending 280Hz -> 200Hz)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.linearRampToValueAtTime(180, now + 0.28);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  } else if (type === "gentle") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(392.0, now);
    osc.frequency.linearRampToValueAtTime(440.0, now + 0.2);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }
}
