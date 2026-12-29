import { expect, test } from "vitest";
import type { Doc } from "../../convex/_generated/dataModel";
import { clock, dayLabel, inText, nextHour, splitReminders } from "./reminderList";

const NOW = new Date(2026, 11, 29, 22, 30).getTime();
const MIN = 60_000, HOUR = 60 * MIN;
const reminder = (title: string, r: Partial<Doc<"reminders">>) => ({ _creationTime: 0, title, isActive: true, ...r }) as Doc<"reminders">;

test("groups what's to come by day, soonest first, and keeps finished ones apart", () => {
  const { next, days, done } = splitReminders([
    reminder("later", { fireAt: NOW + 72 * HOUR }),
    reminder("breakfast", { fireAt: NOW + 10 * HOUR, repeatDaily: true }),
    reminder("medicine", { fireAt: NOW + HOUR }),
    reminder("old", { fireAt: NOW - 48 * HOUR, isActive: false }),
    reminder("just done", { fireAt: NOW - HOUR, isActive: false }),
    reminder("never scheduled", {}),
  ], NOW);
  expect(next?.title).toBe("medicine");
  expect(days.map((d) => [d.label, d.items.map((i) => i.title)])).toEqual([
    ["Today", ["medicine"]],
    ["Tomorrow", ["breakfast"]],
    ["Fri, 1 Jan", ["later"]],
  ]);
  expect(done.map((d) => d.title)).toEqual(["just done", "old", "never scheduled"]);
  expect(splitReminders([], NOW)).toEqual({ next: undefined, days: [], done: [] });
});

test("times read naturally", () => {
  expect(clock(NOW)).toBe("10:30 PM");
  expect(dayLabel(NOW + 2 * HOUR, NOW)).toBe("Tomorrow");
  expect([-1, 1, 20 * MIN, HOUR, 5 * HOUR, 26 * HOUR, 72 * HOUR].map((ms) => inText(NOW + ms, NOW))).toEqual(["now", "in 1 min", "in 20 min", "in 1 h", "in 5 h", "in 2 days", "in 3 days"]);
});

test("a new reminder starts at the next full hour, also across midnight", () => {
  expect(nextHour(NOW)).toEqual({ rawDate: "2026-12-29", time: "23:00" });
  expect(nextHour(NOW + HOUR)).toEqual({ rawDate: "2026-12-30", time: "00:00" });
});
