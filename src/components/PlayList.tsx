"use client";

import Link from "next/link";
import { STORIES } from "../../convex/storyData";
import { SOUNDS } from "@/data/speech";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { DAILY_GOAL, dayNumber, movesDoneToday, soundCounts, thisWeek } from "@/utils/playStats";
import { t, type Key } from "@/i18n";
import { Contained, cardStyle } from "@/components/ui";

type Item = { href: string; icon: string; title: Key; text: Key; go: Key; progress?: string; color: string; bg: string; part?: number };

const MOVE: Item = { href: "/play/move", icon: "🐻", title: "Move with Penguin", text: "Short movement games", go: "Play", color: "#1D5FB8", bg: "#E4F0FF" };
const SPEECH: Item = { href: "/play/speech", icon: "🗣️", title: "Speech practice", text: "Say sounds and words with Penguin", go: "Practise", color: "#B93A1E", bg: "#FFE6DC" };
const STORY: Item = { href: "/play/stories", icon: "🌙", title: "Bedtime stories", text: "Calm stories, read aloud", go: "Read", color: "#4B3F8F", bg: "#E6E3FA" };

function Rows({ items }: { items: Item[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} style={{ ...cardStyle, padding: "12px 14px", display: "flex", alignItems: "center", gap: "13px", color: "inherit", textDecoration: "none" }}>
          <span aria-hidden style={{ width: "54px", height: "54px", borderRadius: "17px", backgroundColor: i.bg, fontSize: "1.8rem", display: "grid", placeItems: "center", flexShrink: 0 }}>{i.icon}</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontWeight: 700 }}>{t(i.title)}</span>
            <span style={{ display: "block", fontSize: "0.82rem", color: "var(--text-secondary)" }}>{i.progress ?? t(i.text)}</span>
            {i.part !== undefined && (
              <span aria-hidden style={{ display: "block", height: "7px", marginTop: "6px", borderRadius: "9px", backgroundColor: "#E8EDF4", overflow: "hidden" }}>
                <span style={{ display: "block", height: "100%", width: `${Math.min(1, i.part) * 100}%`, borderRadius: "9px", backgroundColor: i.color }} />
              </span>
            )}
          </span>
          <span style={{ flexShrink: 0, fontSize: "0.82rem", fontWeight: 700, padding: "8px 13px", borderRadius: "999px", backgroundColor: i.bg, color: i.color }}>{t(i.go)}</span>
        </Link>
      ))}
    </div>
  );
}

function Progress() {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  if (!records) return <Rows items={[MOVE, SPEECH, STORY]} />;
  const done = movesDoneToday(records, now);
  const sound = soundCounts(thisWeek(records, now))[0];
  const letter = SOUNDS.find((s) => s.id === sound?.sound)?.letter;
  return (
    <Rows
      items={[
        { ...MOVE, progress: done >= DAILY_GOAL ? t("{done} moves today. Goal reached!", { done }) : t("{done} of {goal} moves done today", { done, goal: DAILY_GOAL }), part: done / DAILY_GOAL },
        letter ? { ...SPEECH, progress: t("{letter} sound: {right} of {total} this week", { letter, right: sound.right, total: sound.total }), part: sound.right / sound.total } : SPEECH,
        { ...STORY, progress: t("Tonight: {story}", { story: STORIES[dayNumber(now) % STORIES.length].title }) },
      ]}
    />
  );
}

/** The three activities with today's progress, for Home. Still opens them if the progress can't load. */
export function PlayList() {
  return <Contained fallback={<Rows items={[MOVE, SPEECH, STORY]} />}><Progress /></Contained>;
}
