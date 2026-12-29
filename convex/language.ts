import { v, type Infer } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import type { Scope } from "./access";

// The languages of the app and the teddy. The app uses this file too, so it imports nothing else.

export const vLanguage = v.union(v.literal("en"), v.literal("ml"));
export type Language = Infer<typeof vLanguage>;

/** What one family's teddy speaks (teddyLanguage.ts). */
export const languageOf = async (ctx: QueryCtx, scope: Scope): Promise<Language> =>
  (await ctx.db.query("teddy_settings").withIndex("by_teddy", (q) => q.eq("teddy", scope)).first())?.language ?? "en";

/** Decides the voice: a sentence with Malayalam letters gets a Malayalam one, whatever the settings are. */
export const isMalayalam = (text: string) => /[\u0D00-\u0D7F]/.test(text);

export const NOT_RECOGNISED_SPEECH = "Sorry, I couldn't read that sign. Please try again.";
export const SPEAKER_TEST = "Hello! This is the Upsaathi speaker test.";

/** What the teddy says often, in Malayalam. Stories stay in English. */
export const MALAYALAM_PHRASES: Record<string, string> = {
  "I want food": "എനിക്ക് ഭക്ഷണം വേണം",
  "I want water": "എനിക്ക് വെള്ളം വേണം",
  "I need the toilet": "എനിക്ക് ടോയ്‌ലറ്റിൽ പോകണം",
  "Something hurts": "എനിക്ക് വേദനിക്കുന്നു",
  "Please help me": "എന്നെ ഒന്ന് സഹായിക്കൂ",
  "It's okay, I'm here with you.": "സാരമില്ല, ഞാൻ കൂടെയുണ്ട്.",
  "Take a slow breath with me.": "എന്റെ കൂടെ പതുക്കെ ഒന്ന് ശ്വാസമെടുക്കൂ.",
  "Your family is coming.": "വീട്ടുകാർ വരുന്നുണ്ട്.",
  "Well done!": "വളരെ നന്നായി!",
  "Good try!": "നല്ല ശ്രമം!",
  "Let's play again!": "നമുക്ക് വീണ്ടും കളിക്കാം!",
  [NOT_RECOGNISED_SPEECH]: "ക്ഷമിക്കണം, ആ ആംഗ്യം മനസ്സിലായില്ല. ഒന്നുകൂടി കാണിക്കൂ.",
  [SPEAKER_TEST]: "ഹലോ! ഇത് Upsaathi സ്പീക്കർ പരിശോധനയാണ്.",
  // The starter signs, spelled as in signTemplates.ts
  good: "നല്ലത്",
  victory: "വിജയം",
  Love: "സ്നേഹം",
  i: "ഞാൻ",
  You: "നിങ്ങൾ",
  Bad: "ചീത്ത",
  Food: "ഭക്ഷണം",
  left: "ഇടത്",
  think: "ചിന്തിക്കുക",
  three: "മൂന്ന്",
  "I Love You": "എനിക്ക് നിങ്ങളെ ഇഷ്ടമാണ്",
  "Thank You": "നന്ദി",
  Hello: "ഹലോ",
  Super: "സൂപ്പർ",
  four: "നാല്",
};

/** A sentence in the teddy's language. What a family wrote itself is said as they wrote it. */
export const localize = (text: string, language: Language) => (language === "ml" ? (MALAYALAM_PHRASES[text] ?? text) : text);

/** "ഉച്ചയ്ക്ക് 2:30 ആയി": in Malayalam the part of the day comes before the hour. */
function malayalamTime(time: string) {
  const [, h, minutes] = time.match(/^(\d{1,2}):(\d{2})$/) ?? [];
  if (h === undefined) return `സമയം ${time} ആയി`;
  const hour = Number(h);
  const part = hour < 4 ? "രാത്രി" : hour < 12 ? "രാവിലെ" : hour < 16 ? "ഉച്ചയ്ക്ക്" : hour < 19 ? "വൈകുന്നേരം" : "രാത്രി";
  const hour12 = hour % 12 || 12;
  return minutes === "00" ? `${part} ${hour12} മണിയായി` : `${part} ${hour12}:${minutes} ആയി`;
}

/** What the teddy says when a reminder is due. The title is said as it was typed. */
export const reminderText = ({ time, title }: { time: string; title: string }, language: Language) =>
  language === "ml" ? `${malayalamTime(time)}. ഓർമ്മിപ്പിക്കുന്നു: ${title}` : `It is ${time}, time for ${title}`;
