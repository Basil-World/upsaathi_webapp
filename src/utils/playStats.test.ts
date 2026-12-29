import { describe, expect, test } from "vitest";
import { MOVES } from "../data/moves";
import { SOUNDS } from "../data/speech";
import { currentLevel, movesDoneToday, needsNothing, readyForNext, soundCounts, stars, thisWeek, todaysMoves, type PlayRecord } from "./playStats";

const NOW = new Date(2026, 9, 14, 15).getTime();
const HOUR = 60 * 60 * 1000;
const bear = MOVES[0];
let n = 0;
const rec = (r: Partial<PlayRecord>): PlayRecord => ({ id: String(n++), at: NOW - HOUR, game: "move", item: bear.id, result: "done", level: 0, ...r });

describe("levels", () => {
  test("start at the easiest and follow the last try", () => {
    expect(currentLevel([], bear)).toBe(0);
    expect(currentLevel([rec({ level: 2 }), rec({ level: 1 })], bear)).toBe(2);
    expect(currentLevel([rec({ level: 99 })], bear)).toBe(bear.levels.length - 1);
  });
  test("the next one is offered after 3 of the last 4 were done right without help", () => {
    const tried = rec({ result: "tried" });
    expect(readyForNext([rec({}), tried, rec({}), rec({})], bear, 0)).toBe(true);
    expect(readyForNext([rec({}), rec({})], bear, 0)).toBe(false);
    expect(readyForNext([tried, tried, rec({}), rec({}), rec({})], bear, 0)).toBe(false);
    expect(readyForNext([rec({ easier: true }), rec({}), rec({})], bear, 0)).toBe(false);
    const top = bear.levels.length - 1;
    expect(readyForNext([rec({ level: top }), rec({ level: top }), rec({ level: top })], bear, top)).toBe(false);
  });
});

test("today's moves need nothing special, differ from each other, and change each day", () => {
  const today = todaysMoves(MOVES, 5, NOW);
  expect(today).toHaveLength(3);
  expect(new Set(today).size).toBe(3);
  expect(today.every(needsNothing)).toBe(true);
  expect(todaysMoves(MOVES, 5, NOW + 24 * HOUR)).not.toEqual(today);
  expect(todaysMoves(MOVES, 10, NOW).some((m) => m.littleOnly)).toBe(false);
});

test("counts today, this week and stars", () => {
  const records = [rec({}), rec({ result: "tried" }), rec({ game: "story" }), rec({ at: NOW - 20 * HOUR }), rec({ at: NOW - 8 * 24 * HOUR })];
  expect(movesDoneToday(records, NOW)).toBe(1);
  expect(stars(thisWeek(records, NOW))).toBe(2);
});

test("speech counts per sound, without skipped words", () => {
  const say = (item: string, result: PlayRecord["result"]) => rec({ game: "speech", item, result });
  expect(soundCounts([say("b:ball", "done"), say("m:mango", "done"), say("m:moon", "tried"), say("m:milk", "skipped")])).toEqual([
    { sound: "m", right: 1, total: 2 },
    { sound: "b", right: 1, total: 1 },
  ]);
});

test("ids in the content are unique, so results can't get mixed up", () => {
  expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
  for (const s of SOUNDS) {
    const items = s.levels.flatMap((l) => l.items.map((i) => i.text));
    expect(new Set(items).size).toBe(items.length);
  }
});
