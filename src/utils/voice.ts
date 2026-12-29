import { isMalayalam } from "../../convex/language";

// The phone's own voice, used by the games. One line at a time: a new line replaces the last.

const ALERT_MS = 8_000; // how long the games stay quiet for a spoken alert
const FRIENDLY = /neerja|heera|swara|veena|samantha|zira|aria|jenny|sonia|female/i;

export type SpeechEnd = "ended" | "stopped";

let stopCurrent: (() => void) | null = null;
let quietUntil = 0;
const alertListeners = new Set<() => void>();

/** A voice for this text, or null when the phone has none for its language. */
function pickVoice(text: string) {
  if (isMalayalam(text)) return window.speechSynthesis.getVoices().find((v) => /^ml\b/i.test(v.lang)) ?? null;
  const english = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const indian = english.filter((v) => /^en[-_]in/i.test(v.lang));
  return indian.find((v) => FRIENDLY.test(v.name)) ?? indian[0] ?? english.find((v) => FRIENDLY.test(v.name)) ?? english[0] ?? null;
}

/** Roughly how long reading a text aloud takes, slowly. */
export const readingMs = (text: string) => 1500 + text.length * 85;

export function stopVoice() {
  stopCurrent?.();
}

/** Called when a cry or fall is announced: games stop talking at once and stay quiet for a moment. */
export function giveWayToAlert() {
  quietUntil = Date.now() + ALERT_MS;
  stopVoice();
  alertListeners.forEach((l) => l());
}

/** Runs when a cry or fall is announced, to pause a story. Returns a function that stops listening. */
export function onAlert(listener: () => void) {
  alertListeners.add(listener);
  return () => void alertListeners.delete(listener);
}

/** Says an alert at once. In English when the phone has no voice for the words, so an alert is never silent. */
export function sayAlert(text: string, english: string) {
  if (!("speechSynthesis" in window)) return;
  const voice = isMalayalam(text) ? pickVoice(text) : null;
  const line = new SpeechSynthesisUtterance(voice ? text : english);
  if (voice) {
    line.voice = voice;
    line.lang = voice.lang;
  }
  window.speechSynthesis.speak(line);
}

/** Says a text. "stopped" means something interrupted it: another line, leaving the page, or an alert. */
export function say(text: string, rate = 0.9): Promise<SpeechEnd> {
  stopVoice();
  if (Date.now() < quietUntil) return Promise.resolve("stopped");
  return new Promise((resolve) => {
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    // Some phones never report the end of a line, and some have no voice: go on after a fair time
    let timer: ReturnType<typeof setTimeout>;
    const finish = (how: SpeechEnd) => {
      if (stopCurrent !== stop) return;
      stopCurrent = null;
      clearTimeout(timer);
      resolve(how);
    };
    const stop = () => {
      finish("stopped");
      synth?.cancel();
    };
    stopCurrent = stop;
    // Sentence by sentence, because Chrome cuts off long texts
    const sentences = text.match(/[^.!?…]+[.!?…]*["”]?/g) ?? [text];
    const next = () => {
      if (stopCurrent !== stop) return;
      const sentence = sentences.shift();
      if (!sentence) return finish("ended");
      clearTimeout(timer);
      timer = setTimeout(next, synth ? readingMs(sentence) * 2 + 3000 : readingMs(sentence));
      if (!synth) return;
      const line = new SpeechSynthesisUtterance(sentence);
      line.voice = pickVoice(sentence);
      line.lang = line.voice?.lang ?? (isMalayalam(sentence) ? "ml-IN" : "en-IN");
      line.rate = rate;
      line.pitch = 1.1;
      let done = false;
      line.onend = line.onerror = () => {
        if (!done) next();
        done = true;
      };
      synth.speak(line);
    };
    next();
  });
}
