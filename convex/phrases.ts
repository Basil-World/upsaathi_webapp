import { STORIES } from "./storyData";
import { STARTER_SIGNS } from "./signTemplates";
import { MALAYALAM_PHRASES, NOT_RECOGNISED_SPEECH, SPEAKER_TEST } from "./language";

// What the teddy says often. The speech for these is made in advance (speech.ts), so the teddy
// gets it at once and nobody pays for it twice. Never put anything about one child in here:
// every family shares these clips.

export { NOT_RECOGNISED_SPEECH, SPEAKER_TEST };

export const PHRASES = {
  needs: ["I want food", "I want water", "I need the toilet", "Something hurts", "Please help me"],
  comfort: ["It's okay, I'm here with you.", "Take a slow breath with me.", "Your family is coming."],
  praise: ["Well done!", "Good try!", "Let's play again!"],
  signs: STARTER_SIGNS.map((s) => s.name),
  other: [NOT_RECOGNISED_SPEECH, SPEAKER_TEST],
  malayalam: Object.values(MALAYALAM_PHRASES),
  stories: STORIES.flatMap((s) => s.pages.map((p) => p.text)),
};

// Short sentences first, so they are ready before the long stories
export const COMMON_PHRASES = [...new Set(Object.values(PHRASES).flat())];
const COMMON = new Set(COMMON_PHRASES);
export const isCommon = (text: string) => COMMON.has(text);
