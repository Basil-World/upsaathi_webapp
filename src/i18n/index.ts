import { useSyncExternalStore } from "react";
import { MALAYALAM_PHRASES, type Language } from "../../convex/language";
import { ml } from "./ml";

// The language of the app on this phone: English or Malayalam. Each person picks their own.
// Sentences are looked up by their English text, so the code stays readable and TypeScript
// refuses a sentence that has no translation. Games and stories are English only.

export type { Language };
export type Key = keyof typeof ml;
type Vars = Record<string, string | number>;

export const LANGUAGES: { id: Language; name: string }[] = [
  { id: "en", name: "English" },
  { id: "ml", name: "മലയാളം" },
];

const KEY = "upsaathi_language";
const listeners = new Set<() => void>();
let chosen: Language | null = null;
// What t() uses. Stays English while React takes over the server's page, which is in English.
let shown: Language = "en";

function read(): Language {
  if (chosen === null) {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // storage blocked: goes by the phone's own language
    }
    chosen = saved === "ml" || saved === "en" ? saved : navigator.language.toLowerCase().startsWith("ml") ? "ml" : "en";
  }
  return chosen;
}

export function setLanguage(language: Language) {
  chosen = language;
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // lasts until the page is reloaded
  }
  listeners.forEach((l) => l());
}

/** React asks this once it has taken over the page, and after each change. */
const show = () => (shown = read());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** For the few components above everything else (AccountGate): what is inside them starts again in the new language. */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, show, () => "en" as const);
}

export const currentLanguage = () => shown;

/** For dates and times. English keeps the phone's own style. */
export const locale = () => (shown === "ml" ? "ml-IN" : undefined);

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => String(vars[name] ?? all)) : text);

/** A sentence in this phone's language. Not for constants outside components: those are made only once. */
export const t = (text: Key, vars?: Vars) => fill(shown === "ml" ? ml[text] : text, vars);

/** The same with elements in it, such as a link: tx("Read {link}", { link: <a …/> }). */
export const tx = (text: Key, parts: Record<string, React.ReactNode>): React.ReactNode[] =>
  t(text).split(/\{(\w+)\}/).map((piece, i) => (i % 2 ? parts[piece] : piece));

// Messages of the backend that contain something, such as a name
const WITH_PARTS: Key[] = [
  "A sign called \"{name}\" already exists",
  "not sure it was \"{sign}\" ({percent}%)",
  "photos disagree ({details})",
  "Online · {signs} built-in signs · {ms} ms",
];
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** For text that comes from the backend or from a list: translated when we know it, else as it is. */
export function translate(text: string): string {
  if (shown === "en") return text;
  const same = (ml as Record<string, string>)[text] ?? MALAYALAM_PHRASES[text];
  if (same) return same;
  for (const key of WITH_PARTS) {
    const names = [...key.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const found = text.match(new RegExp(`^${key.split(/\{\w+\}/).map(escaped).join("(.*)")}$`));
    if (found) return t(key, Object.fromEntries(names.map((name, i) => [name, found[i + 1]])));
  }
  return text;
}
