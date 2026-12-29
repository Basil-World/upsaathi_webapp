import { expect, test } from "vitest";
import { isMalayalam } from "../../convex/language";
import { ml } from "./ml";
import { PARTS } from "./privacy";

const blanks = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
// The same in both languages
const SAME = /^(\d+(am|pm)|GPS|Save as PDF|\{n\} km\/h|\{from\} to \{to\}|\{count\} of \{all\})$/;

test.each(Object.entries(ml))("%s", (english, malayalam) => {
  expect(blanks(malayalam)).toEqual(blanks(english));
  if (!SAME.test(english)) expect(isMalayalam(malayalam)).toBe(true);
});

test("the privacy page is complete in both languages", () => {
  for (const text of PARTS.flatMap((p) => [p.title, ...p.points])) {
    expect(isMalayalam(text.ml), text.en).toBe(true);
    expect(isMalayalam(text.en)).toBe(false);
  }
});
