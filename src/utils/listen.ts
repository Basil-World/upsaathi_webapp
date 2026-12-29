import { phoneSetting } from "./phoneSetting";

// "Penguin listens": the browser's own speech recognition, as a hint for the parent. It can
// send the sound to the browser's maker (Google, Apple), so it stays off until a parent turns it on.
// It often misjudges young children, so it never marks a word wrong: the parent decides.

export const listening = phoneSetting("upsaathi_play_listen");

type Recognition = {
  lang: string;
  maxAlternatives: number;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
};
type SpeechWindow = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

const recognizer = () => {
  const w = window as unknown as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canListen = () => typeof window !== "undefined" && !!recognizer();

const DIGITS: Record<string, string> = { "2": "two", "7": "seven" }; // recognisers write numbers as digits
const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(/\s+/).filter(Boolean).map((w) => DIGITS[w] ?? w);

/** Is the wanted word, or both words in order, in one of the recogniser's guesses? */
export function wasHeard(wanted: string, guesses: string[]) {
  const target = ` ${words(wanted).join(" ")} `;
  return guesses.some((g) => ` ${words(g).join(" ")} `.includes(target));
}

export type Heard = "yes" | "unsure" | "blocked" | "failed";

/** Listens for one word or phrase. `cancel` stops it without a result. */
export function listenFor(wanted: string, onDone: (heard: Heard) => void) {
  const Recognizer = recognizer();
  let over = false;
  const finish = (heard: Heard) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    onDone(heard);
  };
  const rec = Recognizer && new Recognizer();
  const cancel = () => {
    over = true;
    clearTimeout(timer);
    rec?.abort();
  };
  const timer = setTimeout(() => {
    finish("unsure");
    rec?.abort();
  }, 10_000);
  if (!rec) {
    finish("failed");
    return cancel;
  }
  rec.lang = "en-IN";
  rec.maxAlternatives = 5;
  rec.onresult = (e) => finish(wasHeard(wanted, Array.from(e.results[0] ?? [], (g) => g.transcript)) ? "yes" : "unsure");
  rec.onerror = (e) => finish(e.error === "not-allowed" ? "blocked" : e.error === "no-speech" ? "unsure" : "failed");
  rec.onend = () => finish("unsure");
  try {
    rec.start();
  } catch {
    finish("failed");
  }
  return cancel;
}
