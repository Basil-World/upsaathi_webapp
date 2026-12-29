import type { Move } from "@/data/moves";

export type PlayRecord = {
  id: string;
  at: number;
  game: "move" | "speech" | "story";
  item: string;
  result: "done" | "tried" | "skipped";
  level?: number;
  amount?: number;
  easier?: boolean;
};

export const DAILY_GOAL = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export function dayStart(now: number, daysAgo = 0) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.getTime();
}

/** A number that goes up by one each day, to offer something different every day. */
export const dayNumber = (now: number) => {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
};

const ofMove = (records: PlayRecord[], id: string) => records.filter((r) => r.game === "move" && r.item === id && r.result !== "skipped");

/** The level this move was last played at. Records are newest first. */
export function currentLevel(records: PlayRecord[], move: Move) {
  const last = ofMove(records, move.id)[0]?.level ?? 0;
  return Math.min(Math.max(0, last), move.levels.length - 1);
}

/** Time for a harder level: 3 of the last 4 tries at this one were done right, without help. */
export function readyForNext(records: PlayRecord[], move: Move, level: number) {
  if (level >= move.levels.length - 1) return false;
  const tries = ofMove(records, move.id).filter((r) => r.level === level && !r.easier).slice(0, 4);
  return tries.filter((r) => r.result === "done").length >= 3;
}

/** Moves a home needs nothing special for. */
export const needsNothing = (move: Move) => move.needs.every((n) => n.kind !== "needed");

export const fitsAge = (move: Move, age: number | undefined) => !move.littleOnly || age === undefined || age < 8;

export function todaysMoves(moves: Move[], age: number | undefined, now: number) {
  const ready = moves.filter((m) => needsNothing(m) && fitsAge(m, age));
  const start = dayNumber(now) % ready.length;
  return Array.from({ length: Math.min(DAILY_GOAL, ready.length) }, (_, i) => ready[(start + i) % ready.length]);
}

export const movesDoneToday = (records: PlayRecord[], now: number) =>
  records.filter((r) => r.game === "move" && r.result === "done" && r.at >= dayStart(now)).length;

/** One star for each move or word done right. Stories give none: they are for settling down. */
export const stars = (records: PlayRecord[]) => records.filter((r) => r.game !== "story" && r.result === "done").length;

export const thisWeek = (records: PlayRecord[], now: number) => records.filter((r) => r.at >= dayStart(now, 6));

/** Words said right per sound, most practised first. Items look like "m:mango". */
export function soundCounts(records: PlayRecord[]) {
  const counts = new Map<string, { sound: string; right: number; total: number }>();
  for (const r of records) {
    if (r.game !== "speech" || r.result === "skipped") continue;
    const sound = r.item.split(":")[0];
    const c = counts.get(sound) ?? { sound, right: 0, total: 0 };
    c.total++;
    if (r.result === "done") c.right++;
    counts.set(sound, c);
  }
  return [...counts.values()].sort((a, b) => b.total - a.total);
}
